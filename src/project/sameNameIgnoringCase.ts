/** RENAME-CASE1: 大文字と小文字（と、濁点・アクセントの持ち方＝Unicode の正規化）を除いて、同じ名前か（純粋）。 */
export function isSameNameIgnoringCase(left: string, right: string): boolean {
  const key = (name: string) => name.normalize('NFC').toLowerCase()
  return key(left) === key(right)
}
