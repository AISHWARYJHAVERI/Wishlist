import { useCallback, useEffect, useState } from 'react'

export type View = 'list' | 'add' | 'cart' | 'developer'

const fromHash = (): View => {
  const h = window.location.hash.replace(/^#\/?/, '')
  return h === 'add' || h === 'cart' || h === 'developer' ? h : 'list'
}

/** Tiny hash router: #/ is the list, #/add the upload page, #/cart the cart, #/developer the about page. Back button works. */
export function useView() {
  const [view, setView] = useState<View>(fromHash)

  useEffect(() => {
    const onHash = () => {
      setView(fromHash())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = useCallback((v: View) => {
    const hash = v === 'list' ? '#/' : `#/${v}`
    if (window.location.hash !== hash) window.location.hash = hash
    else setView(v)
  }, [])

  return { view, go }
}
