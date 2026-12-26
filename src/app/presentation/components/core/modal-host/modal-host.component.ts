import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  viewChild,
  ViewContainerRef,
} from '@angular/core';

import { ModalService } from '../../../services/modal/modal.service';
import { ModalHost } from '../../../services/modal/modal.types';
import { ConfirmationPromptComponent } from '../confirmation-prompt/confirmation-prompt.component';
import { ModalDialogComponent } from '../modal-dialog/modal-dialog.component';

/**
 * Single dialog host rendered once in the app shell.
 *
 * Registers itself with {@link ModalService} so the service can create form
 * content into {@link getContentContainer}, and renders either the form modal
 * or the confirmation prompt based on the service's `kind`. All dialog markup,
 * loading and inline error rendering lives here; pages only talk to the service.
 */
@Component({
  selector: 'app-modal-host',
  templateUrl: './modal-host.component.html',
  styleUrl: './modal-host.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalDialogComponent, ConfirmationPromptComponent],
})
export class ModalHostComponent implements ModalHost {
  private readonly modals = inject(ModalService);

  private readonly contentContainer = viewChild('contentContainer', {
    read: ViewContainerRef,
  });

  readonly kind = this.modals.kind;
  readonly isLoading = this.modals.isLoading;
  readonly errors = this.modals.errors;
  readonly prompt = this.modals.prompt;

  constructor() {
    this.modals.registerHost(this);
    inject(DestroyRef).onDestroy(() => this.modals.unregisterHost());

    effect(() => {
      const kind = this.kind();
      const container = this.contentContainer();

      if (kind === 'form' && container) {
        this.modals.contentRendered();
      }
    });
  }

  /**
   * The slot inside the form modal where the dynamic form component is created.
   * `null` while the form modal (and therefore its projected content) is not
   * rendered, e.g. before the first open or while the modal is loading.
   */
  getContentContainer(): ViewContainerRef | null {
    return this.contentContainer() ?? null;
  }

  onClosed(): void {
    this.modals.close();
  }

  onConfirmed(): void {
    this.modals.accept();
  }

  onCancelled(): void {
    this.modals.close();
  }

  onDismissError(error: unknown): void {
    this.modals.dismissError(error);
  }
}
