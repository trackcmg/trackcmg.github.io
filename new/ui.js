import {S,esc,syncView} from './core.js';
import {icon} from './icons.js';
export function syncBadge(cls=''){const state=syncView();return `<button type="button" class="sync-indicator ${cls}" data-sync-indicator data-state="${state.state}" data-action="about" aria-label="${esc(state.label)}" title="${esc(state.message)}" data-no-i18n><i class="sync-light"></i><span class="sync-label">${esc(state.label)}</span></button>`;}
export const btn=(label,action,attrs='',cls='')=>`<button type="button" class="btn ${cls}" data-action="${action}" ${attrs}>${label}</button>`;
export function toast(message,undo=false){const host=document.getElementById('toasts'),node=document.createElement('div');node.className='toast';node.innerHTML=`${icon('check',17)}<span>${esc(message)}</span>${undo?'<button data-action="undo">Deshacer</button>':''}`;host.append(node);setTimeout(()=>node.remove(),5500);}
let opener;
export function closeModal(){const el=document.querySelector('dialog');if(el){el.close();el.remove();opener?.focus?.();document.dispatchEvent(new Event('dashboard-edit-closed'));}}
export function modal(html,{wide=false,cls=''}={}){closeModal();opener=document.activeElement;const d=document.createElement('dialog');d.className=`modal ${wide?'wide':''} ${cls}`;d.innerHTML=`<button class="icon-btn modal-close" data-action="close" aria-label="Cerrar">${icon('close')}</button>${html}`;document.getElementById('modal-root').append(d);d.querySelectorAll('.detail-heading h2,.detail-heading>p,.detail-review blockquote,.recap-favorite p,.discovery-result h3').forEach(x=>x.setAttribute('data-no-i18n',''));d.showModal();d.addEventListener('click',e=>{if(e.target===d)closeModal();});d.addEventListener('cancel',e=>{e.preventDefault();closeModal();});return d;}
export const sectionHead=(title,caption,action='')=>`<div class="section-head"><div><h2>${title}</h2>${caption?`<p>${caption}</p>`:''}</div>${action}</div>`;
export function pageHead(eyebrow,heading,description,action=''){return `<div class="page-head"><div>${eyebrow.toLocaleLowerCase('es')!==heading.toLocaleLowerCase('es')?`<span class="eyebrow">${eyebrow}</span>`:''}<h1>${heading}</h1>${description?`<p>${description}</p>`:''}</div>${action}</div>`;}
export const empty=(heading,description,action='')=>`<div class="empty-state">${icon('spark',32)}<h3>${heading}</h3><p>${description}</p>${action}</div>`;
export function guardBanner(){
 if(!S.guardAlert)return '';
 return `<div class="guard-banner" role="alert"><span class="guard-icon">${icon('shield',18)}</span><div><b>Protección de datos activada</b><p>${esc(S.guardAlert.message)}</p></div><div class="guard-actions">${btn('Ver copias','data-tools','','small')}${btn('Entendido','dismiss-guard','','small ghost')}</div></div>`;
}
export function settings(){
 const d=modal(`<span class="eyebrow">PREFERENCIAS</span><h2>Ajustes</h2>
  <div class="setting-row"><div>${icon('library')}<span><b>Diseño</b><small>Diseño de la página</small></span></div><select id="settingLayout" aria-label="Diseño de la página"><option value="new" ${S.ui.layout==='new'?'selected':''}>Nueva</option><option value="classic" ${S.ui.layout==='classic'?'selected':''}>Clásica</option></select></div>
  <div class="setting-row"><div>${icon(S.ui.theme==='light'?'sun':'moon')}<span><b>Apariencia</b><small>Tema claro u oscuro</small></span></div><button class="switch ${S.ui.theme==='light'?'on':''}" data-action="theme" aria-label="Cambiar entre claro y oscuro" aria-pressed="${S.ui.theme==='light'}"><span></span></button></div>
  <div class="setting-row"><div>${icon(S.ui.privacy?'eyeoff':'eye')}<span><b>Modo privacidad</b><small>Oculta importes y cantidades</small></span></div><button class="switch ${S.ui.privacy?'on':''}" data-action="privacy" aria-label="Alternar modo privacidad" aria-pressed="${S.ui.privacy}"><span></span></button></div>
  <div class="setting-row"><div>${icon('gym')}<span><b>Objetivo semanal</b><small>Sesiones por semana</small></span></div><select id="settingGoal" aria-label="Objetivo semanal de entrenamiento">${[1,2,3,4,5,6,7].map(n=>`<option value="${n}" ${n===S.ui.weekGoal?'selected':''}>${n} sesiones</option>`).join('')}</select></div>
  <div class="setting-row"><div>${icon('library')}<span><b>Idioma</b></span></div><select id="settingLanguage" aria-label="Idioma"><option value="es" ${S.ui.language==='es'?'selected':''}>Español</option><option value="en" ${S.ui.language==='en'?'selected':''}>English</option></select></div>
  <div class="shortcut-list"><span>Buscar en todo <kbd>Ctrl K</kbd></span><span>Acción rápida <kbd>N</kbd></span><span>Modo privacidad <kbd>P</kbd></span><span>Cerrar <kbd>Esc</kbd></span></div>
  <div class="editor-menu">${btn(icon('shield',17)+' Copias, historial y restauración','data-tools')}${btn(icon('wallet',17)+' Editar cartera','portfolio-editor')}${btn(icon('gym',17)+' Actividades y rutinas','life-manager')}</div>
  <div class="settings-actions">${btn(icon('undo',17)+' Deshacer último cambio','undo')}${btn('Cerrar sesión','signout','','ghost')}</div>`);
 return d;
}
