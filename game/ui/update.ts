/** Built files carry a content hash, so different names mean different code. */
const names=(doc:Document)=>[...doc.querySelectorAll('script[src],link[rel=stylesheet]')]
  .map(el=>(el.getAttribute('src')??el.getAttribute('href')!).split('/').pop()).sort().join()
const current=names(document)

/** Asks the server for the page itself. "reload" also refreshes the browser's cached copy. */
export async function hasUpdate():Promise<boolean>{
  const response=await fetch(location.pathname,{cache:'reload'})
  if(!response.ok) throw Error('检查更新失败 '+response.status)
  const next=names(new DOMParser().parseFromString(await response.text(),'text/html'))
  return !!next && next!==current
}
