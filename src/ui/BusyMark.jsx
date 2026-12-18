// The small open book shown inside a button while it works (a page turns). Styles: .yyc-busymark in src/index.css. Decorative: the button keeps its words ("Saving…") and aria-busy.
export function BusyMark() {
  return <span className="yyc-busymark" aria-hidden="true"><i className="l" /><i className="r" /><i className="f" /><b /></span>
}
