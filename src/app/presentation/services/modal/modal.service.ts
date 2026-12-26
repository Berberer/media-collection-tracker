import {
  ComponentRef,
  DestroyRef,
  EnvironmentInjector,
  inject,
  Service,
  signal,
  Type,
  ViewContainerRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter, Observable, Subject } from 'rxjs';

import { markAsHandled } from '../../../core/errors';
import {
  ConfirmationHandle,
  ModalAlreadyOpenError,
  ModalConfirmOptions,
  ModalEvent,
  ModalForm,
  ModalHandle,
  ModalHost,
  ModalOpenOptions,
} from './modal.types';

/**
 * Which kind of dialog the host should render. `'none'` means no dialog is open.
 */
type ModalKind = 'form' | 'confirm' | 'none';

/**
 * The single dialog currently owned by the service. A handle keeps a reference
 * to its `ActiveDialog` so a stale handle can be recognised and ignored.
 */
interface ActiveDialog {
  readonly id: number;
  readonly kind: 'form' | 'confirm';
  readonly events: Subject<ModalEvent<unknown>>;
}

/**
 * The work that creates the form component once the host's content slot is
 * available. Captures the typed component and inputs so the service itself
 * never has to handle untyped input records.
 */
interface PendingContent {
  readonly create: (container: ViewContainerRef) => void;
}

let nextDialogId = 0;

/**
 * Owns the lifecycle of the single modal dialog rendered by the app shell.
 *
 * Pages call {@link open} for form dialogs and {@link confirm} for yes/no
 * prompts, then settle the returned handle once their NGXS action completes.
 * Markup, loading/error state and backdrop handling live in the host component
 * (registered through {@link registerHost}); the service only tracks state and
 * emits the handle's events.
 */
@Service()
export class ModalService {
  private readonly router = inject(Router);
  private readonly environmentInjector = inject(EnvironmentInjector);
  private readonly destroyRef = inject(DestroyRef);

  private host: ModalHost | null = null;
  private active: ActiveDialog | null = null;
  private pendingContent: PendingContent | null = null;
  private contentRef: ComponentRef<unknown> | null = null;

  private readonly kindSignal = signal<ModalKind>('none');
  private readonly loadingSignal = signal(false);
  private readonly errorsSignal = signal<readonly unknown[]>([]);
  private readonly promptSignal = signal('');

  /**
   * The kind of dialog the host should render, or `'none'` when nothing is open.
   */
  readonly kind = this.kindSignal.asReadonly();

  /**
   * Whether the open dialog is in its loading state.
   */
  readonly isLoading = this.loadingSignal.asReadonly();

  /**
   * Errors rendered inline by the open dialog, in the order {@link ModalHandle.fail}
   * reported them. Cleared when the dialog is submitted again, when it enters the
   * loading state, and when it closes.
   */
  readonly errors = this.errorsSignal.asReadonly();

  /**
   * The prompt text of the open confirmation dialog. Empty for form dialogs.
   */
  readonly prompt = this.promptSignal.asReadonly();

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationStart => event instanceof NavigationStart),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.close());
  }

  /**
   * Registers the host component so the service can render form content into it.
   * Called by the host on construction.
   *
   * Only one host is supported; registering another one replaces the current
   * host (the previously created form content is not moved over).
   */
  registerHost(host: ModalHost): void {
    this.host = host;
    this.createPendingContent();
  }

  /**
   * Detaches the host and dismisses any open dialog, so the service can never be
   * left owning a dialog that has nowhere to render (which would make every
   * later `open`/`confirm` throw). Form content created in the host's container
   * is dropped.
   */
  unregisterHost(): void {
    this.finish(true);
    this.host = null;
    this.pendingContent = null;
    this.destroyContent();
  }

  /**
   * Called by the host once the modal's content slot has rendered, so any form
   * component that was waiting can be created into it.
   */
  contentRendered(): void {
    this.createPendingContent();
  }

  /**
   * Called by the host when the user accepts the open confirmation prompt.
   * Emits `saved` with `true` on the handle's `events` stream while keeping the
   * prompt open, so the caller can run its action and then close it with
   * {@link ModalHandle.succeed} or {@link ModalHandle.cancel}.
   */
  accept(): void {
    if (this.active?.kind !== 'confirm' || this.loadingSignal()) {
      return;
    }

    this.emitSaved(true);
  }

  /**
   * Removes a previously failed error from the inline error list shown by the
   * dialog. Called by the host when the user dismisses an error.
   */
  dismissError(error: unknown): void {
    this.errorsSignal.update((errors) => errors.filter((candidate) => candidate !== error));
  }

  /**
   * Cancels the open dialog (as if the user closed it). Called by the host for
   * backdrop clicks and cancel buttons, and by the service on navigation. Emits
   * `cancelled` on the handle's `events` stream before completing it.
   */
  close(): void {
    if (!this.active) {
      return;
    }

    this.finish(true);
  }

  /**
   * Opens a form dialog rendering `component` with the given inputs.
   *
   * `inputs` may be a factory. It is evaluated when the form component is
   * actually created, i.e. after the dialog leaves its loading state, so it can
   * read data that was dispatched/loaded while the dialog was shown.
   *
   * @throws {ModalAlreadyOpenError} When a dialog is already open.
   */
  open<Input, Result>(
    component: Type<ModalForm<Input, Result>>,
    inputs: Input | (() => Input),
    options: ModalOpenOptions = {},
  ): ModalHandle<Result> {
    const active = this.begin('form', options.loading ?? false);
    const resolveInputs = (): Input => {
      // `inputs` cannot be told apart from an `Input` type that is itself a
      // function; such inputs have to be passed through a factory.
      if (typeof inputs === 'function') {
        return (inputs as () => Input)();
      }
      return inputs;
    };

    this.pendingContent = {
      create: (container): void => {
        const contentRef = container.createComponent(component, {
          environmentInjector: this.environmentInjector,
        });
        this.contentRef = contentRef;

        try {
          contentRef.instance.setInputs(resolveInputs());
        } catch (error) {
          // The form cannot render without its inputs: drop it and surface the
          // failure inline instead of leaving a broken dialog behind.
          this.destroyContent();
          this.failFor(active, error);
          return;
        }

        contentRef.instance.saved.subscribe((payload) => {
          if (this.isCurrent(active)) {
            this.emitSaved(payload);
          }
        });
      },
    };
    this.createPendingContent();

    return {
      events: active.events.asObservable() as Observable<ModalEvent<Result>>,
      setLoading: (loading) => this.setLoadingFor(active, loading),
      succeed: () => this.succeedFor(active),
      fail: (error) => this.failFor(active, error),
      cancel: () => this.cancelFor(active),
    };
  }

  /**
   * Opens a confirmation prompt with the given options.
   *
   * @throws {ModalAlreadyOpenError} When a dialog is already open.
   */
  confirm(options: ModalConfirmOptions): ConfirmationHandle {
    const active = this.begin('confirm', options.loading ?? false);
    this.promptSignal.set(options.prompt);

    return {
      events: active.events.asObservable() as Observable<ModalEvent<boolean>>,
      setLoading: (loading) => this.setLoadingFor(active, loading),
      succeed: () => this.succeedFor(active),
      fail: (error) => this.failFor(active, error),
      cancel: () => this.cancelFor(active),
    };
  }

  private begin(kind: 'form' | 'confirm', loading: boolean): ActiveDialog {
    if (this.active) {
      throw new ModalAlreadyOpenError();
    }

    const active: ActiveDialog = {
      id: nextDialogId++,
      kind,
      events: new Subject<ModalEvent<unknown>>(),
    };

    this.active = active;
    this.kindSignal.set(kind);
    this.loadingSignal.set(loading);
    this.errorsSignal.set([]);
    this.promptSignal.set('');

    return active;
  }

  /**
   * Creates the pending form component into the host's content slot.
   *
   * Form content is only created once the dialog is no longer loading: the host
   * renders the slot even while the spinner is shown, and creating the form
   * synchronously would resolve its inputs before the data it needs has loaded.
   */
  private createPendingContent(): void {
    if (!this.pendingContent || this.loadingSignal()) {
      return;
    }

    const container = this.host?.getContentContainer();
    if (!container) {
      return;
    }

    const { create } = this.pendingContent;
    this.pendingContent = null;
    // The host reuses its content slot across dialogs, so drop whatever a
    // previous dialog left behind before creating the new content.
    container.clear();
    create(container);
  }

  private destroyContent(): void {
    const contentRef = this.contentRef;
    this.contentRef = null;

    if (contentRef && !contentRef.hostView.destroyed) {
      contentRef.destroy();
    }
  }

  private isCurrent(active: ActiveDialog): boolean {
    return this.active?.id === active.id;
  }

  /**
   * Emits `saved` on the active handle's `events` stream without closing the
   * dialog. The dialog stays open until the caller settles it, so save and
   * confirmation flows can keep their spinner visible while the action runs and
   * submit again after a failure.
   *
   * Ignored while the dialog is loading, so a form cannot start a second action
   * while one is already in flight (matching the confirmation prompt guard).
   * Submitting also clears the inline errors of the previous attempt.
   */
  private emitSaved(value: unknown): void {
    if (!this.active || this.loadingSignal()) {
      return;
    }

    this.errorsSignal.set([]);
    this.active.events.next({ type: 'saved', payload: value });
  }

  private setLoadingFor(active: ActiveDialog, loading: boolean): void {
    if (!this.isCurrent(active)) {
      return;
    }

    this.setLoading(loading);
  }

  /**
   * Applies the loading state to the open dialog. Leaving the loading state also
   * creates the form content that was waiting for the dialog's data.
   */
  private setLoading(loading: boolean): void {
    this.loadingSignal.set(loading);

    if (loading) {
      // A retry starts a new attempt, so the previous attempt's error no longer
      // applies (it must not sit above the spinner).
      this.errorsSignal.set([]);
      return;
    }

    this.createPendingContent();
  }

  private succeedFor(active: ActiveDialog): void {
    if (!this.isCurrent(active)) {
      return;
    }

    this.finish(false);
  }

  private failFor(active: ActiveDialog, error: unknown): void {
    if (!this.isCurrent(active)) {
      return;
    }

    markAsHandled(error);
    this.errorsSignal.update((errors) => (errors.includes(error) ? errors : [...errors, error]));
    this.setLoading(false);
  }

  private cancelFor(active: ActiveDialog): void {
    if (!this.isCurrent(active)) {
      return;
    }

    this.finish(true);
  }

  /**
   * Completes the handle's `events` stream (emitting `cancelled` first when the
   * dialog is being dismissed without being settled) and tears the dialog down.
   */
  private finish(emitCancelled: boolean): void {
    const active = this.active;
    if (!active) {
      return;
    }

    // Tear down before notifying: a subscriber that opens the next dialog from
    // its `cancelled`/`complete` handler must not trip the one-at-a-time guard.
    this.reset();

    if (emitCancelled) {
      active.events.next({ type: 'cancelled' });
    }
    active.events.complete();
  }

  private reset(): void {
    this.active = null;
    this.pendingContent = null;
    this.destroyContent();
    this.kindSignal.set('none');
    this.loadingSignal.set(false);
    this.errorsSignal.set([]);
    this.promptSignal.set('');
  }
}
