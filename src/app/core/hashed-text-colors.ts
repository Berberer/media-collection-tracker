import { Clonable } from './clonable';

export abstract class HashedTextColors<T> extends Clonable<T> {
  backgroundColorHex = '#FFFFFF';

  abstract getColorHashingTextBasis(): string;

  setBackgroundColor(model: Partial<{ backgroundColorHex: string }>): void {
    if (model.backgroundColorHex) {
      this.backgroundColorHex = model.backgroundColorHex;
    }
  }
}
