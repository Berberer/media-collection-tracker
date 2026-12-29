import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField, required } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { ModalForm } from '../../../services/modal/modal.types';

enum PurchaseMethod {
  DIRECT = 'direct',
  DELIVERY = 'delivery',
}

interface PurchaseMethodFormData {
  readonly purchaseMethod: PurchaseMethod;
  readonly purchaseDate: Date;
}

/** Inputs accepted by the purchase-method dialog when opened as a modal dialog. */
export interface PurchaseMethodDialogInputs {
  /** The volume's release date, used to default the purchase method. */
  readonly releaseDate: Date | null;
}

@Component({
  selector: 'app-purchase-method-dialog',
  templateUrl: './purchase-method-dialog.component.html',
  styleUrl: './purchase-method-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FormsModule, FormField],
})
export class PurchaseMethodDialogComponent extends ModalForm<
  PurchaseMethodDialogInputs,
  { purchaseDate: Date; inDelivery: boolean }
> {
  readonly saved = output<{ purchaseDate: Date; inDelivery: boolean }>();

  readonly purchaseMethodFormData = signal<PurchaseMethodFormData>({
    purchaseMethod: PurchaseMethod.DIRECT,
    purchaseDate: new Date(),
  });

  /**
   * Defaults the purchase method to Delivery for volumes with a future
   * release date (a preorder), Direct otherwise. Direct stays selectable
   * in all cases.
   */
  setInputs(inputs: PurchaseMethodDialogInputs): void {
    const hasFutureReleaseDate = inputs.releaseDate !== null && inputs.releaseDate > new Date();
    if (hasFutureReleaseDate) {
      this.purchaseMethodFormData.update((data) => ({
        ...data,
        purchaseMethod: PurchaseMethod.DELIVERY,
      }));
    }
  }

  readonly purchaseMethodForm = form(this.purchaseMethodFormData, (schemaPath) => {
    required(schemaPath.purchaseMethod);
    required(schemaPath.purchaseDate);
  });

  onSave(): void {
    if (this.purchaseMethodForm().valid()) {
      this.saved.emit({
        purchaseDate: this.purchaseMethodFormData().purchaseDate,
        inDelivery: this.purchaseMethodFormData().purchaseMethod === PurchaseMethod.DELIVERY,
      });
    }
  }
}
