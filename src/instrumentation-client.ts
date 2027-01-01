// Page translators and some browser extensions move the text that React put on the page. When React later removes or
// inserts next to it, the browser throws and the whole page is lost. The node is already gone from there, so carry on.
const remove = Node.prototype.removeChild, insert = Node.prototype.insertBefore
Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
  if (child.parentNode === this) return remove.call(this, child) as T
  // the translator's wrapper still shows the old text, but nothing points to it any more
  return child
}
Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, before: Node | null): T {
  return insert.call(this, node, before && before.parentNode !== this ? null : before) as T
}
export {}
