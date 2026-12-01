export function bindButton(
  button: HTMLButtonElement,
  activate: () => void,
  drop?: (x: number, y: number) => void,
): void {
  button.addEventListener('pointerdown', (event) => {
    if (event.isPrimary && event.button === 0) button.setPointerCapture(event.pointerId)
  })

  button.addEventListener('pointerup', (event) => {
    if (!event.isPrimary || event.button !== 0 || !button.hasPointerCapture(event.pointerId)) return
    const { clientX, clientY } = event
    if (button.contains(document.elementFromPoint(clientX, clientY))) activate()
    else drop?.(clientX, clientY)
  })

  button.addEventListener('click', (event) => {
    // Pointer releases already activate. A zero click count preserves keyboard and assistive activation.
    if (event.detail === 0) activate()
  })
}
