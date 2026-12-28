"""描いた絵の塗りつぶし検査と、全部の形×難しさを指でなぞって解く検査（要 playwright）"""
import sys, os, math, random
from playwright.sync_api import sync_playwright
URL='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','index.html'))
FLOOD='''([N])=>{let bad=[],n=0;for(const [id,lv] of Object.entries(__G.D))lv.forEach((m,L)=>{for(let s=1;s<=N;s++){n++;
const z=Maze.make(m,L,s*31+L),k=1.1,W=Math.ceil(m.size[0]*k)+20,H=Math.ceil(m.size[1]*k)+20;
const run=(extra)=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.setTransform(k,0,0,k,10,10);
 __G.drawMaze(x,m,extra==null?z:{...z,hide:new Set([...z.open].filter(i=>i!==extra))},'#000');
 const d=x.getImageData(0,0,W,H).data,see=new Uint8Array(W*H),P=c=>Math.round(m.cells[c][1]*k+10)*W+Math.round(m.cells[c][0]*k+10),q=[P(z.start)];see[q[0]]=1;let out=false;
 while(q.length){const i=q.pop();if(d[i*4+3]<40)out=true;for(const j of [i-1,i+1,i-W,i+W])if(!see[j]&&d[j*4]>70&&d[j*4+3]>200||(!see[j]&&d[j*4+3]<40&&(out=true)))if(d[j*4+3]>200){see[j]=1;q.push(j)}}
 return{ok:!!see[P(z.goal)],out,all:m.cells.every((_,i)=>see[P(i)])}};
 const a=run(null);if(!a.ok||a.out||!a.all)bad.push([id,L,s,'道',JSON.stringify(a)]);
 const j=1+Math.floor((z.path.length-1)*((s*0.37)%1)),e=z.adj[z.path[j-1]].find(v=>v[0]===z.path[j])[1];if(run(e).ok)bad.push([id,L,s,'壁もれ',e]);
}});return{n,bad}}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':820,'height':1180}); pg.goto(URL); pg.wait_for_timeout(300)
    r=pg.evaluate(FLOOD,[25]); print('塗りつぶし検査',r['n'],'問 失敗',len(r['bad']),r['bad'][:8])
    if len(sys.argv)>1: sys.exit()
    for nm,(w,h) in {'iPad':(820,1180),'スマホ':(390,780)}.items():
        pg=b.new_page(viewport={'width':w,'height':h}); err=[]; pg.on('pageerror',lambda e:err.append(str(e))); pg.goto(URL); pg.wait_for_timeout(300)
        ok=0; ng=[]
        for id in pg.evaluate('Object.keys(MAZE_DATA)'):
            for L in range(3):
                pg.evaluate('([i,l])=>__G.start(i,l,77+l)',[id,L]); pg.wait_for_timeout(60)
                if nm=='スマホ' and L==2 and pg.is_visible('#zoom'): pg.click('#zoom'); pg.wait_for_timeout(350)
                # 正解の道を、少し手ぶれさせながらなぞる
                way=pg.evaluate('__G.route(__G.s.path)'); amp=pg.evaluate('__G.D["%s"][%d].w'%(id,L))*.22; rnd=random.Random(5)
                x,y=pg.evaluate('c=>__G.screen(c)',way[0]); pg.mouse.move(x,y); pg.mouse.down()
                if pg.evaluate('__G.s.zoomed'):   # 画面が動くので、人と同じように玉を見ながら少し先をさす
                    for _ in range(1200):
                        q=pg.evaluate('__G.s.won?null:__G.screen(__G.cells()[__G.ahead()??__G.s.goal])')
                        if not q: break
                        pg.mouse.move(q[0]+rnd.uniform(-4,4),q[1]+rnd.uniform(-4,4)); pg.wait_for_timeout(40)
                    way=way[:1]
                for c in way[1:]:
                    c=[c[0]+rnd.uniform(-amp,amp),c[1]+rnd.uniform(-amp,amp)]
                    x,y=pg.evaluate('c=>__G.screen(c)',c); pg.mouse.move(x,y,steps=3)
                try: pg.wait_for_function('__G.s.won',timeout=3500); ok+=1
                except Exception: ng.append((id,L,pg.evaluate('[__G.s.cur,__G.s.goal,__G.s.path.indexOf(__G.s.cur),__G.s.path.length]')))
                pg.mouse.up()
        print(nm,'なぞって解けた',ok,'/36',ng,err)
    b.close()
