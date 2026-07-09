import { Service } from '@angular/core';
import ColorHash from 'color-hash';

import { HashedTextColors } from '../hashed-text-colors';

@Service()
export class ColorService {
  private readonly colorHasher = new ColorHash();

  public stringToColorHex(s: string): string {
    return this.colorHasher.hex(s);
  }

  public applyTextColorHashing<T extends HashedTextColors<T>>(model: T): void {
    const backgroundColorHex = this.stringToColorHex(model.getColorHashingTextBasis());

    model.setBackgroundColor({ backgroundColorHex });
  }
}
