import { OutputEmitterRef, ViewContainerRef } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Base class for a component rendered as modal content by `ModalService`.
 *
 * Subclasses own their inputs: they declare the input shape, store the values
 * and apply them in {@link setInputs}, so `ModalService` never deals with input
 * names or untyped records. The component emits its result through
 * {@link saved} whenever the user submits it.
 *
 * @typeParam Input The data the dialog is opened with.
 * @typeParam Result The payload emitted by the component's `saved` output.
 */
export abstract class ModalForm<Input, Result> {
  /**
   * Emitted every time the user submits the form, so a form that stays open
   * after a failed save can be submitted again.
   */
  abstract readonly saved: OutputEmitterRef<Result>;

  /**
   * Applies the inputs the dialog was opened with. Called once, when the
   * component is created (after the dialog leaves its loading state).
   */
  abstract setInputs(inputs: Input): void;
}

/**
 * Base class for modal content that is opened without any inputs (for example a
 * dialog whose content is self-contained).
 *
 * @typeParam Result The payload emitted by the component's `saved` output.
 */
export abstract class InputlessModalForm<Result> extends ModalForm<void, Result> {
  setInputs(): void {
    // This dialog takes no inputs.
  }
}

/**
 * Event emitted on a modal handle's `events` stream.
 *
 * - `saved`: the form emitted `saved`, or the confirmation prompt was accepted.
 *   Emitted on **every** submit, so a form that stays open after a failed save
 *   can be submitted again. Not emitted while the dialog is loading (a dialog
 *   only accepts one action at a time).
 * - `cancelled`: the dialog was closed without being settled (cancel button,
 *   backdrop click or navigation), or the caller invoked `cancel`.
 *
 * The stream completes when the dialog tears down (after `succeed`/`cancel` or a
 * cancel/backdrop close).
 *
 * @typeParam R The payload carried by the `saved` event.
 */
export type ModalEvent<R> =
  { readonly type: 'saved'; readonly payload: R } | { readonly type: 'cancelled' };

/**
 * Behaviour shared by every dialog handle, regardless of whether the dialog is
 * a form or a confirmation prompt.
 */
export interface ModalHandleBase {
  /**
   * Enter or leave the loading state. While loading, the dialog disables the
   * backdrop close and its buttons and shows the spinner (with the current
   * content dimensions); a submit from the content is ignored, and the inline
   * errors of the previous attempt are cleared.
   */
  setLoading(loading: boolean): void;

  /**
   * Close the dialog after a successful action. Completes the `events` stream
   * without emitting `cancelled`. Settling an already-closed handle is a no-op,
   * and a stale handle cannot settle a newer dialog.
   */
  succeed(): void;

  /**
   * Keep the dialog open, render `error` inline, and mark the error as handled
   * so the global toast does not duplicate it. Errors accumulate (newest last)
   * until they are dismissed, the dialog is submitted again, or it enters the
   * loading state. Works for form dialogs **and** confirmation prompts. No-op
   * once the handle is closed.
   */
  fail(error: unknown): void;

  /**
   * Settle the dialog as cancelled: emit `cancelled` (if still open) and close
   * it. Settling an already-closed handle is a no-op, and a stale handle cannot
   * settle a newer dialog.
   */
  cancel(): void;
}

/**
 * Handle returned by `ModalService.open` for a form dialog.
 *
 * @typeParam R The result payload emitted by the form's `saved` output event.
 */
export interface ModalHandle<R> extends ModalHandleBase {
  /**
   * Emits `saved` with the form's payload every time the user submits the form
   * (the dialog stays open so the caller can show a spinner), and `cancelled`
   * when the dialog is closed without settling (cancel button, backdrop click or
   * navigation). Completes when the dialog closes.
   */
  readonly events: Observable<ModalEvent<R>>;
}

/**
 * Handle returned by `ModalService.confirm` for a confirmation prompt.
 */
export interface ConfirmationHandle extends ModalHandleBase {
  /**
   * Emits `saved` with `true` every time the user accepts the prompt (the
   * prompt stays open so the caller can show a spinner), and `cancelled` when
   * the prompt is dismissed (cancel button, backdrop click or navigation).
   * Completes when the dialog closes, so deferred-close flows (delete,
   * mark-as-delivered) can keep the prompt open while the action runs.
   */
  readonly events: Observable<ModalEvent<boolean>>;
}

/**
 * Options accepted by `ModalService.open`.
 */
export interface ModalOpenOptions {
  /**
   * Start the dialog in the loading state, e.g. while the data its form needs
   * is still loading. Defaults to `false`.
   */
  readonly loading?: boolean;
}

/**
 * Options accepted by `ModalService.confirm`.
 */
export interface ModalConfirmOptions {
  /**
   * The prompt text, already translated by the caller.
   */
  readonly prompt: string;

  /**
   * Start the prompt in the loading state. Defaults to `false`.
   */
  readonly loading?: boolean;
}

/**
 * Thrown by `ModalService` when a dialog is opened while another is already
 * open. Dialogs are never stacked or queued; the guard surfaces accidental
 * double-opens loudly during development.
 */
export class ModalAlreadyOpenError extends Error {
  constructor() {
    super(
      'A modal dialog is already open. Close the current dialog before opening another; dialogs are not stacked or queued.',
    );
    this.name = 'ModalAlreadyOpenError';
  }
}

/**
 * Contract implemented by the modal host component and handed to
 * `ModalService` on construction.
 *
 * The host renders the single `<app-modal-dialog>` / `<app-confirmation-prompt>`
 * and exposes the `ViewContainerRef` inside the modal's projected content, so
 * the service can create the dynamic form component there. The getter returns
 * `null` while the modal (and therefore its content slot) is not rendered.
 */
export interface ModalHost {
  getContentContainer(): ViewContainerRef | null;
}
