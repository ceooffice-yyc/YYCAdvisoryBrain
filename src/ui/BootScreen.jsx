// The loading screen: an open book with pages turning (styles are inline in index.html so it shows before any script arrives; the markup is the same).
export function BootScreen({ text = 'Loading YYC Advisory Brain…' }) {
  return (
    <div className="boot" role="status">
      <div className="bk-book" aria-hidden="true">
        <span className="bk-spark" /><i className="bk-l" /><i className="bk-r" />
        <i className="bk-f" style={{ '--i': 0 }} /><i className="bk-f" style={{ '--i': 1 }} /><i className="bk-f" style={{ '--i': 2 }} />
        <i className="bk-cv" />
      </div>
      <p>{text}</p>
    </div>
  )
}
