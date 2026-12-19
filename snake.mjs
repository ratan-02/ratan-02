import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const response = await fetch('https://github.com/users/ratan-02/contributions', {
  signal: AbortSignal.timeout(20000)
})
if (!response.ok) throw Error('Calendar HTTP ' + response.status)
const html = await response.text()
const days = []
for (const [cell] of html.matchAll(/<td\b[^>]+data-date="[^"]+"[^>]*>/g)) {
  const field = name => cell.match(new RegExp('data-' + name + '="([^"]+)"'))?.[1]
  const date = field('date')
  assert.match(date, /^\d{4}-\d\d-\d\d$/)
  const x = Number(field('ix')), y = new Date(date).getUTCDay(), level = Number(field('level'))
  assert([x,y,level].every(Number.isInteger) && x >= 0 && x < 54 && level >= 0 && level <= 4)
  days.push({x,y,level,date})
}
assert(days.length >= 350 && days.length <= 378)
assert.equal(new Set(days.map(d => d.x + ',' + d.y)).size,days.length)
const width = Math.max(...days.map(d => d.x)) + 1
const food = days.filter(d => d.level)
const last = days.map(d => d.date).sort().at(-1)

// Travel through each active column in one direction so the tail never crosses itself.
let x = -2, y = 3
const path = [[x,y]]
function go(tx,ty) {
  while(x < tx) path.push([++x,y])
  while(y !== ty) { y += Math.sign(ty-y); path.push([x,y]) }
}
for(let col=0; col<width; col++){
  const ys = food.filter(d => d.x===col).map(d => d.y)
  if(!ys.length) continue
  const lo = Math.min(...ys), hi = Math.max(...ys)
  // Make the turn before entering a column if both sides have food.
  if (lo < y && hi > y) go(col-1, y-lo < hi-y ? lo : hi)
  const down = y <= lo
  go(col, down ? hi : lo)
  const next = food.filter(d=>d.x===col+1).map(d=>d.y)
  if (Math.min(...next)<y && Math.max(...next)>y) {
    go(col, down ? Math.max(...next) : Math.min(...next))
  }
}
go(width+1,y)
assert.equal(new Set(path.map(p=>p.join(','))).size,path.length)
for(let i=1; i<path.length; i++){
  const [a,b] = path[i-1], [c,d] = path[i]
  assert.equal(Math.abs(a-c)+Math.abs(b-d),1)
}
const tail = 10
const steps = path.length + tail + 24
const speed = 113
const duration = steps*speed
const pct = n => (100*n/steps).toFixed(4)+'%'
const px = (a,b) => 'translate('+a*16+'px,'+b*16+'px)'
const animation = path.map(([a,b],i) => pct(i)+'{transform:'+px(a,b)+'}').join('')
let styles = `
text{font-family:Consolas,"Liberation Mono",monospace}
@media(prefers-reduced-motion:no-preference){
  .snake{animation:run ${duration}ms linear infinite both}
  .pellet{animation-duration:${duration}ms;animation-timing-function:linear;animation-iteration-count:infinite}
  @keyframes run{${animation}100%{transform:${px(x,y)}}}
`
const palette=['#1c1d25','#80202d','#c62338','#f93949','#ff8583']
const box = (a,b,w,h,c,r=2) => `<rect x="${a}" y="${b}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
let grid = '', pellets = ''
for(const d of days){
  const {x,y,level} = d
  grid += box(x*16,y*16,13,13,palette[0],3)
  if(!level) continue
  const i = path.findIndex(([a,b])=>x===a && y===b)
  assert(i>0)
  const refill = steps-22+12*x/width
  styles += `@keyframes eat${i}{0%,${pct(i-.42)}{opacity:1}${pct(i)},${pct(refill)}{opacity:0}${pct(refill+4)},100%{opacity:1}}\n`
  pellets += `<g class="pellet" style="animation-name:eat${i}">${box(x*16,y*16,13,13,palette[level],3)}</g>`
}
styles += '}'
let snake = ''
for(let i=tail;i>=0;i--){
  const size = i===0?17:15-Math.floor(i*.85)
  const inset = (13-size)/2
  const color = i===0?'#fff4e7':`rgb(255,${Math.round(178-14*i)},${Math.round(160-10*i)})`
  const eyes = i===0?box(8,1,3,4,'#280a0d',1)+box(8,8,3,4,'#280a0d',1):''
  snake += `<g class="snake" style="animation-delay:${i*speed}ms" transform="translate(${(tail-i)*16} 48)">${box(inset,inset,size,size,color,Math.min(5,size/3))}${eyes}</g>`
}
const w = width*16+52
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="205" viewBox="0 0 ${w} 205" role="img">
<title>Ratan Kumar · Contribution snake · ${food.length} active days through ${last}</title>
<style>${styles}</style>
<defs><clipPath id="board"><rect x="-3" y="-3" width="${width*16+3}" height="116"/></clipPath></defs>
${box(0,0,w,205,'#08090c')}
${box(28,28,11,11,'#ff424b')}
<text x="52" y="40" font-size="19" font-weight="bold" fill="#f4f2f2">contribution snake</text>
<text x="${w-29}" y="40" font-size="16" text-anchor="end" fill="#b6b5bf">${food.length} active days · ${last}</text>
<g transform="translate(28 67)" clip-path="url(#board)">${grid}${pellets}${snake}</g>
</svg>\n`
await writeFile('assets/snake.svg',svg)
console.log({days:days.length,active:food.length,steps:path.length,duration,last})

