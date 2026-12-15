const el = id => document.getElementById(id)

function setupFit() {
  // Illustrative sRGB values in Macbeth ColorChecker order.
  const target='735244 c29682 627a9d 576c43 8580b1 67bdaa d67e2c 505ba6 c15a63 5e3c6c 9dbc40 e0a32e 383d96 469449 af363c e7c71f bb5695 0885a1 f3f3f2 c8c8c8 a0a0a0 7a7a79 555555 343434'
    .split(' ').map(hex=>hex.match(/../g).map(v=>parseInt(v,16)))
  const sensor=target.map(([r,g,b])=>[b,g,r])
  function drawChart(chart,detail,colors){
    const ctx=el(chart).getContext('2d')
    const zoom=el(detail).getContext('2d')
    ctx.fillStyle='#22211f'
    ctx.fillRect(0,0,610,410)
    colors.forEach((rgb,i)=>{
      ctx.fillStyle='rgb('+rgb.join(',')+')'
      ctx.fillRect(10+100*(i%6),10+100*Math.floor(i/6),90,90)
      if(i===14){
        zoom.fillStyle=ctx.fillStyle
        zoom.fillRect(0,0,zoom.canvas.width,zoom.canvas.height)
      }
    })
  }
  drawChart('referenceChart','reference',target)
  function correct(m,[r,g,b]){
    return [m[0]*r+m[2]*b,g,m[6]*r+m[8]*b]
  }
  function evaluate(matrix){
    let loss=0
    const gradient=[0,0]
    for(let i=0;i<18;i++){
      const [r,,b]=sensor[i]
      const [red,,blue]=correct(matrix,sensor[i])
      const dr=red-target[i][0], db=blue-target[i][2]
      loss+=dr*dr+db*db
      gradient[0]+=dr*(b-r)
      gradient[1]+=db*(r-b)
    }
    return {gradient,loss:loss/54}
  }
  const steps=[], history=[0,0]
  let weights=[0,0]
  for(let n=0;n<=30;n++){
    const [a,b]=weights
    const matrix=[1-a,0,a,0,1,0,b,0,1-b]
    const {gradient,loss}=evaluate(matrix)
    steps.push({matrix,loss})
    weights=weights.map((v,i)=>{
      const g=gradient[i]
      history[i]+=g*g
      return v-.195*g/Math.sqrt(history[i]+1e-8)
    })
  }
  const last=steps.length-1
  const coords=steps.map(({loss},i)=>[12+i*276/last,113-98*loss/steps[0].loss])
  function render(){
    const step=Number(el('tuning').value)
    const {matrix,loss}=steps[step]

    drawChart('currentChart','preview',sensor.map(rgb=>correct(matrix,rgb)))
    const [x,y]=coords[step]
    el('map').innerHTML=`
      <path d="M12 10V113H288 M12 64H288" fill="none" stroke="#ccc7b9"/>
      <polyline points="${coords.join(' ')}" stroke="#bab6ac" stroke-dasharray="3 4" fill="none"/>
      <polyline points="${coords.slice(0,step+1).join(' ')}" stroke="#a33e28" stroke-width="3" fill="none"/>
      <circle cx="${x}" cy="${y}" r="5" fill="#a33e28"/>
      <text x="10" y="134">Start</text><text x="288" y="134" text-anchor="end">Step 30</text>`
    el('loss').textContent=loss.toFixed(1)
    el('step').textContent='Step '+step+' of '+last
    const previous=steps[Math.max(step-1,0)].matrix
    el('matrixTable').querySelectorAll('td').forEach((cell,i)=>{
      const diff=matrix[i]-previous[i]
      cell.className=Math.abs(diff)<.00005?'':diff>0?'up':'down'
      cell.textContent=matrix[i].toFixed(4)
    })
  }
  const slider=el('tuning'), play=el('runFit')
  let timer
  function pauseFit(){
    clearTimeout(timer)
    timer=null
    const step=Number(slider.value)
    play.textContent=step===last?'↻ Replay':step?'▶ Resume':'▶ Play'
  }
  function scheduleStep(){
    // Give the larger early color changes more time on screen.
    timer=setTimeout(()=>{
      slider.stepUp()
      render()
      if(Number(slider.value)===last) pauseFit()
      else scheduleStep()
    },Number(slider.value)<6?500:220)
  }
  slider.oninput=()=>{pauseFit();render()}
  play.onclick=()=>{
    if(timer){pauseFit();return}
    if(Number(slider.value)===last){
      slider.value=0
      render()
    }
    play.textContent='Ⅱ Pause'
    scheduleStep()
  }
  pauseFit()
  render()
  el('fit').hidden=false
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting) return
      observer.disconnect()
      for(const id of ['preview','reference']){
        const detail=el(id), rect=detail.getBoundingClientRect()
        const box=detail.parentElement.querySelector('.region').getBoundingClientRect()
        const dx=box.left+box.width/2-rect.left-rect.width/2
        const dy=box.top+box.height/2-rect.top-rect.height/2
        detail.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+box.width/rect.width+')'},{transform:'none'}],{duration:850,easing:'ease-out'})
      }
    },{threshold:.9})
    observer.observe(el('preview'))
  }
}

function setupPhoto() {
  const image = el('lake')

  const warm = el('warm')
  const scene = el('scene')
  const after = el('after')
  for(const canvas of [scene,after,warm]){
    canvas.width=image.naturalWidth
    canvas.height=image.naturalHeight
  }
  const ctx = scene.getContext('2d')
  const inverse = after.getContext('2d')
  ctx.drawImage(image,0,0)
  const {width,height} = scene
  const source = ctx.getImageData(0,0,width,height)
  const frame = ctx.createImageData(width,height)
  const pixels = source.data
  const slider=el('passes'), run=el('runInverse')
  const limit=Number(slider.max)
  const passMs=8400/limit
  // Damped Newton iteration for the demo's monotone per-channel curves.
  const tables = [0.78,0.16,-0.76].map(strength=>{
    const offset = x => strength*x*(1-x)
    return Array.from({length:256},(_,i)=>{
      const original = i/255
      const observed = original+offset(original)
      let estimate = observed
      return Array.from({length:limit+1},(_,pass)=>{
        const result = 255*estimate
        if(pass<limit){
          const error=estimate+offset(estimate)-observed
          const slope=1+strength*(1-2*estimate)
          estimate-=error/(slope*(limit-pass))
        }
        return result
      })
    })
  })
  const blend=el('blend')
  blend.width=width
  blend.height=height
  const overlay=blend.getContext('2d')
  let position=0, drawn=-1, request=0
  function paintPass(context,n){
    for(let i=0;i<pixels.length;i+=4){
      for(let c=0;c<3;c++) frame.data[i+c]=tables[c][pixels[i+c]][n]
      frame.data[i+3]=255
    }
    context.putImageData(frame,0,0)
  }
  // Crossfade consecutive estimates without reprocessing every animation frame.
  function recover(value){
    position=value
    const n=Math.floor(value)
    if(n!==drawn){
      paintPass(inverse,n)
      if(n<limit) paintPass(overlay,n+1)
      drawn=n
    }
    blend.style.opacity=value-n
    slider.value=n
    el('stage').textContent='Inverse · '+n+(n===1?' pass':' passes')
    el('passCount').value=n+' / '+limit
  }
  function pauseInverse(){
    cancelAnimationFrame(request)
    request=0
    run.textContent=position===limit?'↻ Replay':position?'▶ Resume':'▶ Play inverse'
  }
  slider.oninput=()=>{recover(Number(slider.value));pauseInverse()}
  run.onclick=()=>{
    if(request){pauseInverse();return}
    if(position===limit) recover(0)
    const start=performance.now()-position*passMs
    run.textContent='Ⅱ Pause'
    function advance(now){
      recover(Math.min(limit,Math.max(0,(now-start)/passMs)))
      if(position===limit) pauseInverse()
      else request=requestAnimationFrame(advance)
    }
    request=requestAnimationFrame(advance)
  }
  recover(0)
  warm.getContext('2d').drawImage(after,0,0)
  el('undo').hidden=false

  // Sample two incremental hue/lightness tables and add their offsets.
  const clamp=x=>Math.max(0,Math.min(1,x))
  const grids=['skyGrid','treeGrid','bothGrid'].map(id=>el(id))
  const tables2D=[[],[],[]]
  for(let row=0;row<12;row++){
    for(let col=0;col<24;col++){
      const light=1-row/11
      const sky=clamp((light-.4)*4)*clamp(1-Math.abs(col-2)/5)
      const tree=clamp((.5-light)*5)*clamp(light*9)*clamp(1-Math.abs(col-4)/3)
      const A=[40*sky,-34*sky,-62*sky], B=[6*tree,66*tree,15*tree]
      tables2D[0].push(A)
      tables2D[1].push(B)
      tables2D[2].push(A.map((v,i)=>v+B[i]))

    }
  }
  // Project the same hue/lightness table used by the photo onto a polar mesh.
  grids.forEach((canvas,index)=>{
    const pen=canvas.getContext('2d')
    pen.translate(150,150)
    const turn=2*Math.PI
    const hues=pen.createConicGradient(0,0,0)
    for(let i=0;i<=12;i++) hues.addColorStop(i/12,'hsl('+(-30*i)+' 98% 53%)')
    pen.fillStyle=hues
    pen.beginPath()
    pen.arc(0,0,145,0,turn)
    pen.fill()
    pen.fillStyle='rgba(248,247,239,.67)'
    pen.fill()
    const table=tables2D[index]
    const nodes=table.map(([r,g,b],i)=>{
      const col=i%24, row=Math.floor(i/24)
      const angle=-turn*col/24
      const strength=Math.max(Math.abs(b)/62,g/66)
      // Tangential RGB component shifts hue. Lightness moves the ring.
      const shift=((2*r-g-b)*Math.sin(angle)+Math.sqrt(3)*(g-b)*Math.cos(angle))/510
      const radius=142-row*11+(Math.max(r,g,b)+Math.min(r,g,b))*.19
      const theta=angle-shift
      return {x:radius*Math.cos(theta),y:radius*Math.sin(theta),strength}
    })
    for(let row=0;row<11;row++){
      for(let col=0;col<24;col++){
        const i=row*24+col,j=row*24+(col+1)%24
        const cell=[nodes[i],nodes[j],nodes[j+24],nodes[i+24]]
        const strength=cell.reduce((s,p)=>s+p.strength,0)/4
        pen.beginPath()
        cell.forEach(p=>pen.lineTo(p.x,p.y))
        pen.closePath()
        pen.fillStyle=hues
        pen.globalAlpha=Math.min(1,strength*1.6)
        pen.fill()
        pen.globalAlpha=1
        pen.lineWidth=strength>.12?1.8:1
        pen.strokeStyle=strength>.12?'#34251eaa':'#39383138'
        pen.stroke()
      }
    }
    for(const p of nodes){
      pen.beginPath()
      pen.arc(p.x,p.y,p.strength>.15?2.9:1.4,0,turn)
      pen.fillStyle=p.strength>.15?'#282118':'#49433766'
      pen.fill()
    }
  })
  const frames=[source,...tables2D.map(()=>ctx.createImageData(width,height))]
  for(let i=0;i<pixels.length;i+=4){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
    const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo
    const hue=d===0?0:((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)+6)%6
    const col=hue*4,row=(1-(hi+lo)/510)*11
    const x=Math.floor(col),y=Math.floor(row)
    const left=y*24+x,right=y*24+(x+1)%24
    const below=y===11?0:24, u=col-x,v=row-y
    const strength=clamp(d/20)
    for(let k=0;k<3;k++){
      const table=tables2D[k],out=frames[k+1].data
      for(let c=0;c<3;c++){
        const top=table[left][c]*(1-u)+table[right][c]*u
        const bottom=table[left+below][c]*(1-u)+table[right+below][c]*u
        out[i+c]=pixels[i+c]+strength*((1-v)*top+v*bottom)
      }
      out[i+3]=255
    }
  }
  const prior=el('prior')
  prior.width=width
  prior.height=height
  const buttons=Array.from(el('choices').children)
  const captions=['Compare the sunset and the pines before either LUT is applied.',
    'The sky LUT warms the bright clouds around the sun.',
    'The foliage LUT brings out the green in the pines. The sunset keeps its original color.',
    'The merged LUT applies both corrections in one pass.']
  let mode=0,timer
  function select(next){
    prior.getContext('2d').putImageData(frames[mode],0,0)
    ctx.putImageData(frames[next],0,0)
    if(mode!==next && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      prior.animate([{opacity:1},{opacity:0}],{duration:550})
    }
    mode=next
    el('viewName').textContent=['Original photo','Sky only','Trees only','Both edits merged'][mode]
    el('merge').style.setProperty('--accent',['#514d45','#a33e18','#23633f','#534282'][mode])
    document.querySelector('.focus.sky').hidden=mode===2
    document.querySelector('.focus.trees').hidden=mode===1
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',mode===i))
    grids.forEach((grid,i)=>grid.parentElement.classList.toggle('active',mode===i+1))
    el('caption').textContent=captions[mode]
  }
  function stop(){
    clearInterval(timer)
    timer=null
    el('play').textContent='▶ Play merge'
  }
  buttons.forEach((button,i)=>button.onclick=()=>{stop();select(i)})
  el('play').onclick=()=>{
    if(timer){stop();return}
    select(0)
    el('play').textContent='Stop'
    timer=setInterval(()=>{
      select(mode+1)
      if(mode===3) stop()
    },2200)
  }
  select(0)
  el('merge').hidden=false
}
setupFit()
el('lake').onload=setupPhoto
el('lake').src=lakePreview
