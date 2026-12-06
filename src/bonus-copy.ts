import copy from '../config/copy.json'

export function bonusLine(caption: string): string {
  return copy.bonus.replace('{caption}', () => caption)
}
