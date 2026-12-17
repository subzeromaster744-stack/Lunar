// Envia o formulário de login/instalação e vai para `next` quando der certo.
function authForm(url, body, next) {
  const f = document.getElementById('f'), b = document.getElementById('b'), m = document.getElementById('m');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    m.textContent = '';
    let data;
    try { data = body(); } catch (x) { m.textContent = x.message; return; }
    b.disabled = true;
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Falha ao entrar (' + r.status + ')');
      location.replace(next);
    } catch (x) {
      m.textContent = x.message;
      b.disabled = false;
    }
  });
}
