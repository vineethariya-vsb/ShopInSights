// Floating data-analysis assistant. Talks to POST /api/chat.
const Chatbot = (() => {
  const history = []; // {role, content}
  let busy = false;
  let els;

  const GREETING = "Hi! I'm Insight 👋 I can help with data cleaning, Excel formulas, SQL, pandas, statistics and charts — and with using this portal. What are you working on?";

  // Minimal, safe markdown: escape first, then format code blocks, inline code, bold and bullets.
  function format(text) {
    let html = UI.esc(text);
    html = html.replace(/```(?:\w+)?\n?([\s\S]*?)```/g, (_m, code) => `<pre><code>${code.replace(/\n$/, '')}</code></pre>`);
    html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    return html
      .split('\n')
      .map((line) => (/^\s*[•\-*]\s+/.test(line) ? `<span class="bullet">• ${line.replace(/^\s*[•\-*]\s+/, '')}</span>` : line))
      .join('\n')
      .replace(/(<\/pre>)\n/g, '$1')
      .replace(/\n(?!<)/g, '<br>')
      .replace(/<\/span><br>/g, '</span>');
  }

  function add(role, text) {
    const div = document.createElement('div');
    div.className = 'chat-msg ' + (role === 'user' ? 'user' : 'bot');
    if (role === 'user') div.textContent = text;
    else div.innerHTML = format(text);
    els.messages.appendChild(div);
    els.messages.scrollTop = els.messages.scrollHeight;
    return div;
  }

  async function send(text) {
    text = text.trim();
    if (!text || busy) return;
    busy = true;
    els.send.disabled = true;
    els.suggestions.style.display = 'none';
    add('user', text);
    history.push({ role: 'user', content: text });

    const typing = document.createElement('div');
    typing.className = 'chat-msg bot';
    typing.innerHTML = '<div class="typing"><span></span><span></span><span></span></div>';
    els.messages.appendChild(typing);
    els.messages.scrollTop = els.messages.scrollHeight;

    try {
      const data = await Api.post('/chat', { messages: history });
      typing.remove();
      add('bot', data.reply);
      history.push({ role: 'assistant', content: data.reply });
    } catch (e) {
      typing.remove();
      add('bot', '⚠️ ' + e.message);
      history.pop(); // let the user retry without a dangling message
    } finally {
      busy = false;
      els.send.disabled = false;
      els.input.focus();
    }
  }

  function reset() {
    history.length = 0;
    els.messages.innerHTML = '';
    add('bot', GREETING);
    els.suggestions.style.display = '';
  }

  function init() {
    els = {
      fab: document.getElementById('chatFab'),
      panel: document.getElementById('chatPanel'),
      close: document.getElementById('chatClose'),
      messages: document.getElementById('chatMessages'),
      suggestions: document.getElementById('chatSuggestions'),
      form: document.getElementById('chatForm'),
      input: document.getElementById('chatInput'),
      send: document.getElementById('chatSend'),
    };
    const toggle = (open) => {
      els.panel.classList.toggle('open', open);
      if (open) els.input.focus();
    };
    els.fab.addEventListener('click', () => toggle(!els.panel.classList.contains('open')));
    els.close.addEventListener('click', () => toggle(false));
    els.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = els.input.value;
      els.input.value = '';
      send(v);
    });
    els.suggestions.addEventListener('click', (e) => {
      if (e.target.tagName === 'BUTTON') send(e.target.textContent);
    });
    reset();
  }

  return {
    init,
    show: () => { els.fab.classList.add('visible'); },
    hide: () => { els.fab.classList.remove('visible'); els.panel.classList.remove('open'); reset(); },
  };
})();
