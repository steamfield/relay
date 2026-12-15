/**
 * Private, JSON-safe seam. Compile, layout and draw are separate. No demo keys.
 * compile(source) -> {root:View,child:View|null} or throws SourceError.
 * View = {title:string, summary:string, nodes:Node[], edges:Edge[], story:Story|null}
 * Node = {id,label,kind,subtitle,rows:string[],outside:boolean,inside:number,
 *         status:boolean,details:string[]}. All nonoptional. kind = service/client/worker.
 * inside = count of inner nodes on openable plate (otherwise 0).
 * status true for a state target or named row. details = all distinct nonempty details.
 * Edge = {from,to,label,heavy:boolean}. Edge key is from+'>'+to.
 * Story = {total,poster,steps:[{id,caption,start,end,settle,checkpoint,timed}]}
 * timed = [{depart,arrive,transfers,writes}]. RFC 004 sample.mjs in writes mode.
 * transfers = [{from,to,key,reverse,label,tone,length:1}] in travel direction, key in graph
 * direction. tone = ''/attention/blocked. RouteOffset is a fraction of actual SVG length.
 * writes = [[id,'state',state,detail]]. checkpoint includes every id -> {state,detail}.
 * Times in ms. Absent strings = ''. No ranges or maps needed on success.
 *
 * await layout(view,width) -> {width,height,boxes:Box[],routes:Route[]} or throws SourceError.
 * Box = {id,x,y,w,h,lines:string[],subtitle:string[],detailY:number,
 *        details:[{text,lines:string[]}],rows:[{id,y,h,lines:string[]}]}.
 * Box positions absolute, all text baselines and row rectangles relative to box top.
 * Route = {key,points:[{x,y},...],label:{x,y}|null}. label = baseline center for
 * static edge text. Dynamic sends can use control strip for long or narrow labels.
 * draw(container,viewWithGeometry,open) -> paint(frame). viewWithGeometry =
 * {...view,geometry}. open(nodeId) for child. Draw static immediately. For stories
 * parent immediately calls paint(sample(story,t)), flights have routeOffset 0..1.
 * SVG g[data-node] per plate, g[data-route] per edge, circle[data-packet] per flight
 * each keyed by id or edge key. Node button accessible name includes visible name.
 *
 * Shared text dimensions (CSS px, kerning and ligatures off, system sans).
 * Plate inset 14 each side. Plain names center vertically. Other title baseline y=25 (+20 per line), weight 650 size 15,
 * reserve 24 horizontal for client/worker glyph. Subtitle 13/18 starts +18 from last
 * title baseline. Status 13/18 bold at +23 from preceding baseline if status.
 * Detail 13/18 at detailY then +18/line. All left aligned at x14, no extra indent.
 * Inside count affordance 13px at h-15, reserve separate 28px if inside.
 * Board: same header and status. Rows inset 10 each side, label x=20 13/18 bold,
 * reserve 84px at right within row for status and mark. Row baseline y+19.
 * Board detail inset x20 with own strip. Edge labels 12px semibold. Allow breathing room.
 */

/** A recoverable authoring problem in 1-based source coordinates. */
export class SourceError extends Error {
  constructor(message, repair, line=1, column=1, options) {
    super(message, options)
    this.link = options?.link
    this.diagnostic = {message, repair, line, column}
  }
}
