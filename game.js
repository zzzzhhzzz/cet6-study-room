'use strict';

// A short memory game. Only the supplied rows can appear, including in retries.
(() => {
  const pageNames = {words:'单词', translation:'翻译', writing:'写作', reading:'阅读', exam:'模拟', listening:'听力'};
  const text = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  const normalized = s => s.normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[’‘]/g,"'").toLowerCase();
  const control = (name,label,primary=false) =>
    '<button type="button" data-fg="'+name+'"'+(primary?' class="fg-cta"':'')+'>'+label+'</button>';
  const flight = [[41.6,13.7,13,35],[36.8,27.1,8,42],[33.5,40.4,2,47],[31.5,53.8,-3,46],[29.5,68.9,-9,43]];
  const feather = '<svg aria-hidden="true" viewBox="0 0 42 46"><path d="M7 39Q-2 17 38 3Q36 17 31 22L24 25L29 25Q23 37 7 39Z"/><path d="M2 44Q14 26 31 11"/></svg>';

  function scramble(parts, space) {
    const tiles = parts.slice();
    for(let i=tiles.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [tiles[i],tiles[j]]=[tiles[j],tiles[i]];
    }
    if(tiles.join(space)===parts.join(space)) tiles.push(tiles.shift());
    return tiles;
  }

  function card(row) {
    const word = row.page==='words';
    const start = row.focus && window.studyFocusIndex ? window.studyFocusIndex(row.en,row.focus) : -1;
    const target = word ? row.word : start>=0 ? row.en.slice(start,start+row.focus.length) : '';
    const prompt = text(row.question || row.zh);
    const quote = start>=0 ? '<p class="fg-quote" lang="en">'+text(row.en.slice(0,start))+
      '<span class="fg-blank" aria-label="空格">____</span>'+text(row.en.slice(start+target.length))+'</p>' : '';
    const original = row.question ? '<details><summary>看原文</summary><p lang="en">'+text(row.en)+'</p></details>' : '';
    const answer = target || (row.question ? row.choices[row.answer] : row.en);
    const note = (target&&row.en?'<p lang="en">'+text(row.en)+'</p>':'')+
      (word&&row.cn?'<p>'+text(row.cn)+'</p>':'')+
      (row.note?'<p class="fg-note">'+text(row.note).replace(/【[^【】]{1,6}】/g,match=>'<b>'+match+'</b>')+'</p>':'');
    const split = target.trim().split(/\s+/);
    const space = split.length>1 ? ' ' : '';
    const parts = space ? split : target.match(/.{1,2}/gu) || [];
    const tokens = !space && target.length<=8 ? [...target] : parts;
    // Very long or ambiguous material is reviewed by recalling and comparing, not graded as a spelling test.
    const build = tokens.length>=2 && tokens.length<=10 && new Set(tokens).size>1 &&
      tokens.every(s=>s.length<=24) && !/[.…]{2,}|…/.test(target);
    return {row,prompt,quote,original,answer,note,space,tiles:build ? scramble(tokens,space) : []};
  }

  window.startFeatherGame = function startFeatherGame({root,rows,onExit,onGrade,onStart}) {
    const seen=new Set(), source=rows.filter(row=>{
      const id=row.key||row;
      if(seen.has(id))return false;
      seen.add(id);
      return true;
    });
    const recorded = new Set();
    const game = document.createElement('section');
    game.className='fg';
    game.setAttribute('aria-label','拾羽');
    root.replaceChildren(game);
    let offset=0, batch, queue, turn, picked, back, current, selected, prefix;
    const get = selector=>game.querySelector(selector);
    const count = ()=>picked.size+' / '+batch.length;
    const byName = name=>get('[data-fg="'+name+'"]');
    function start() {
      batch = source.slice(offset,offset+5);
      queue = batch;
      picked = new Set();
      turn = 0;
      back = false;
      draw();
    }
    function wing() {
      return '<aside class="fg-wing" aria-hidden="true"><img src="assets/flight.png" alt="">'+batch.map((row,i)=>{
        const [left,top,rotate,width]=flight[i], hit=picked.has(row);
        const label = row.word || row.focus || row.topic || pageNames[row.page];
        const size=Math.max(3,Math.min(5.2,width/(label.length*.55)));
        return '<span class="'+(hit?'fg-found':'')+'" style="left:'+left+'%;top:'+top+'%;rotate:'+rotate+
          'deg;width:'+width+'%;font-size:'+size+'cqw">'+(hit?text(label):'···')+'</span>';
      }).join('')+'</aside>';
    }
    function render(body,focus) {
      game.innerHTML='<div class="fg-top">'+control('exit','← 返回复盘')+
        '<h1>拾羽</h1><div class="fg-meter" aria-label="已拾 '+count()+'">'+
        batch.map(row=>'<span class="'+(picked.has(row)?'fg-lit':'')+'">'+feather+'</span>').join('')+
        '<b>'+(batch.length?count():'')+'</b></div></div><div class="fg-stage"><div class="fg-side">'+body+'</div>'+
        wing()+'</div>';
      game.querySelector(focus)?.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
    function draw() {
      if(!batch.length){
        render('<h2 tabindex="-1">还没有可拾的羽毛</h2><p>先导入今天的笔记，或标出几个不熟的词。</p>'+
          '<div class="fg-ops">'+control('done','回到复盘',true)+'</div>','h2');
        return;
      }
      if(turn>=queue.length){finish();return}
      current=card(queue[turn]);
      onStart?.();
      selected=[];prefix='';
      const {row,tiles,prompt,quote,original}=current;
      const topic=row.topic||row.group||'我的笔记';
      const title='<p class="fg-label">'+(back?'回程':'第 '+(turn+1)+' 片')+'　'+
        text(pageNames[row.page])+(normalized(topic).includes(normalized(current.answer))?'':' · '+text(topic))+'</p>';
      const ask='<h2 tabindex="-1">'+prompt+'</h2>'+quote+original;
      const collect=tiles.length ? '<div class="fg-fill"><input aria-label="拼回英文" spellcheck="false" '+
        'autocomplete="off" autocapitalize="off" placeholder="点纸片拼回英文，或直接输入">'+
        '<button type="button" data-fg="undo" aria-label="退一步" disabled>⌫</button></div>'+
        '<div class="fg-tiles">'+tiles.map((s,i)=>'<button type="button" lang="en" data-fg="tile" data-i="'+i+'">'+text(s)+'</button>').join('')+'</div>'+
        '<div class="fg-ops">'+control('check','核对 ↗',true)+control('skip','想不起来')+'</div>' :
        '<p>在心里回忆一下，再看原来的答案。</p><div class="fg-ops">'+control('show','看原答案 ↗',true)+'</div>';
      render(title+ask+collect,'h2');
      const input=get('input');
      if(input){
        byName('check').disabled=true;
        input.oninput=()=>{selected=[];prefix=input.value;update()};
        if(!window.matchMedia('(pointer:coarse)').matches)input.focus({preventScroll:true});
      }
    }
    function update() {
      const value=get('input').value;
      byName('check').disabled=!value.trim();
      byName('undo').disabled=!value.length;
      game.querySelectorAll('[data-fg="tile"]').forEach((el,i)=>el.disabled=selected.includes(i));
    }
    function collect(index) {
      const input=get('input');
      if(index===-1){
        if(!selected.length){input.value=[...input.value].slice(0,-1).join('');prefix=input.value;update();return}
        selected.pop();
      }else selected.push(index);
      input.value=[prefix,...selected.map(k=>current.tiles[k])].filter(Boolean).join(current.space);
      update();
      if(!byName('check').disabled)byName('check').focus({preventScroll:true});
    }
    function feedback(ok,typed='') {
      const {row,answer,note,prompt}=current;
      const self=ok===undefined;
      if(!self){
        if(ok)picked.add(row);
        const replay=recorded.has(row);
        recorded.add(row);onGrade(row,ok,replay);
      }
      const label=self?'对照原来的记录':ok?'拾到一片羽毛！':back?'留到下次再回忆':'回程再试一次';
      const ops=self ? control('yes','想起来了',true)+control('no','还没记住') :
        control('next',turn+1<queue.length?'下一片 →':'看看收获 →',true);
      render('<div class="fg-feedback"><p class="fg-label" role="status">'+label+'</p>'+
        '<p>'+prompt+'</p><h2 tabindex="-1" lang="en">'+text(answer)+'</h2>'+
        (typed&&!ok?'<p>刚才拼的是 '+text(typed)+'</p>':'')+note+
        '<div class="fg-ops">'+ops+'</div></div>',self?'h2':'[data-fg="next"]');
      if(ok){
        const n=batch.indexOf(row)+1;
        get('.fg-meter span:nth-child('+n+')').classList.add('fg-gain');
        get('.fg-wing span:nth-of-type('+n+')').classList.add('fg-gain');
      }else if(!self)get('.fg-feedback').classList.add('fg-missed');
    }
    function finish() {
      const missing=batch.filter(r=>!picked.has(r));
      const retry=missing.length&&!back;
      const more=offset+batch.length<source.length;
      const label=missing.length?'拾回了 '+picked.size+' 片':'全部拾回来了！';
      const detail=missing.length ? '<p>还想再看一眼</p><ul>'+missing.map(r=>'<li>'+text(card(r).answer)+'</li>').join('')+'</ul>' :
        '<p>这次的羽毛都回到了燕子身上。</p>';
      render('<div class="fg-finish"><p class="fg-label">本局收获　'+count()+'</p><h2 tabindex="-1">'+label+'</h2>'+
        detail+'<p class="fg-caption">已加入计划的笔记，只按本局第一次回忆的结果排期。</p><div class="fg-ops">'+
        (retry?control('retry','回程再拾 '+missing.length+' 片',true):'')+
        control('again',more?'再拾一组':'再玩一局',!retry)+control('done','结束')+'</div></div>','h2');
    }
    game.onclick=e=>{
      const button=e.target.closest('[data-fg]');
      if(!button||button.disabled||!game.contains(button))return;
      switch(button.dataset.fg){
        case 'done':
        case 'exit': onExit(); break;
        case 'tile': collect(Number(button.dataset.i));break;
        case 'undo': collect(-1);break;
        case 'check':{
          const typed=get('input').value.trim();
          if(typed)feedback(normalized(typed)===normalized(current.answer),typed);
          break;
        }
        case 'skip': feedback(false);break;
        case 'show': feedback();break;
        case 'yes': feedback(true);break;
        case 'no': feedback(false);break;
        case 'next': turn++;draw();break;
        case 'retry': queue=batch.filter(row=>!picked.has(row));back=true;turn=0;draw();break;
        case 'again': offset=offset+batch.length<source.length ? offset+batch.length : 0;start();break;
      }
    };
    game.onkeydown=e=>{
      e.stopPropagation();
      if(e.isComposing||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='Escape'){e.preventDefault();onExit()}
      if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();byName('check').click()}
    };
    start();
  };
})();
