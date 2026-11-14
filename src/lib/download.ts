export function downloadBlob(blob: Blob, filename: string) {
  const desktop = window.litoDesktop
  if (desktop) {
    const ext = filename.includes('.') ? filename.slice(filename.lastIndexOf('.')) : ''
    void blob.arrayBuffer().then((bytes) => desktop.saveFile({ bytes, name: filename, forcePicker: true, ext }))
    return
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
