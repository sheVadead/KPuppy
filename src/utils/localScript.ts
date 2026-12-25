/**
 * Loads an optional data file that ships next to index.html and assigns a
 * global. A script tag works from file:// on webOS, where fetch() of a local
 * file does not. Rejects when the file is not part of this build.
 */
export function loadLocalScript<T>(url: string, read: () => T | undefined): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const ready = read()
    if (ready) {
      resolve(ready)
      return
    }
    const script = document.createElement('script')
    script.src = url
    script.onload = () => {
      script.remove()
      const data = read()
      if (data) resolve(data)
      else reject(new Error(`${url} has no data`))
    }
    script.onerror = () => {
      script.remove()
      reject(new Error(`Failed to load ${url}`))
    }
    document.head.appendChild(script)
  })
}
