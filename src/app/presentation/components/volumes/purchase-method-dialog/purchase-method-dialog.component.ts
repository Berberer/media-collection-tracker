import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField, required } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';

import { InputlessModalForm } from '../../../services/modal/modal.types';

enum PurchaseMethod {
  DIRECT = 'direct',
  DELIVERY = 'delivery',
}

interface PurchaseMethodFormData {
  readonly purchaseMethod: PurchaseMethod;
  readonly purchaseDate: Date;
}

@Component({
  selector: 'app-purchase-method-dialog',
  templateUrl: './purchase-method-dialog.component.html',
  styleUrl: './purchase-method-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FormsModule, FormField],
})
export class PurchaseMethodDialogComponent extends InputlessModalForm<{
  purchaseDate: Date;
  inDelivery: boolean;
}> {
  readonly saved = output<{ purchaseDate: Date; inDelivery: boolean }>();

  readonly purchaseMethodFormData = signal<PurchaseMethodFormData>({
    purchaseMethod: PurchaseMethod.DIRECT,
    purchaseDate: new Date(),
  });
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
