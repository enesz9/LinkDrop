import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, Clipboard, Link2, LoaderCircle, X } from 'lucide-react';
import './style.css';

declare global { interface Window { linkdrop: { resolve: (url: string) => Promise<any>; copy: (value: string) => Promise<boolean>; open: (value: string) => Promise<boolean> } } }

function App() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const host = useMemo(() => { try { return new URL(input.trim()).hostname.replace(/^www\./, ''); } catch { return ''; } }, [input]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!input.trim() || busy) return;
    setBusy(true); setResult(null); setError(''); setCopied(false);
    try { setResult(await window.linkdrop.resolve(input.trim())); }
    catch (err) { setError(err instanceof Error ? err.message : 'Bir hata oluştu.'); }
    finally { setBusy(false); }
  }
  async function copy() { if (result?.destination) { await window.linkdrop.copy(result.destination); setCopied(true); } }

  return <main className="app">
    <header className="header"><div className="brand"><Link2 size={19}/><span>LinkDrop</span></div><span className="header-note">Masaüstü bağlantı aracı</span></header>
    <section className="content">
      <h1>Bağlantıyı çöz</h1>
      <p className="intro">Kısa bağlantıyı aşağıya yapıştır, hedef adresi bulalım.</p>
      <form onSubmit={submit} className="form">
        <div className="input-row"><input value={input} onChange={e=>{setInput(e.target.value);setResult(null);setError('');}} placeholder="https://..." autoFocus/><button type="button" className="clear" onClick={()=>{setInput('');setResult(null);setError('');}} title="Temizle"><X size={16}/></button></div>
        <button className="submit" disabled={!input.trim() || busy} type="submit">{busy ? <><LoaderCircle className="spin" size={16}/> İşleniyor...</> : 'Bağlantıyı çöz'}</button>
      </form>
      {host && <p className="host">Algılanan adres: <strong>{host}</strong></p>}
      {error && <div className="message error">{error}</div>}
      {result && <div className={`result ${result.ok ? 'success' : 'error'}`}>
        <div className="result-title">{result.ok ? <Check size={17}/> : <X size={17}/>}<strong>{result.ok ? 'İşlem tamamlandı' : 'Bağlantı çözümlenemedi'}</strong></div>
        <p>{result.message}</p>
        {result.destination && <><div className="destination">{result.destination}</div><div className="actions"><button onClick={copy} className="copy">{copied ? <Check size={15}/> : <Clipboard size={15}/>} {copied ? 'Kopyalandı' : 'Kopyala'}</button><button onClick={async()=>{try{await window.linkdrop.open(result.destination);}catch(err){setError(err instanceof Error ? err.message : 'Bağlantı açılamadı.');}}} className="open">Bağlantıyı aç</button></div></>}
      </div>}
      <div className="supported"><strong>Şu an desteklenen kısa bağlantılar</strong><span>Bitly, TinyURL, t.co, is.gd, v.gd ve seçili diğer kısaltıcılar.</span><span className="not-supported">Linkvertise, LootLabs ve Work.ink tanınır; doğrulanmış çözümleme desteği henüz yoktur.</span></div>
      <p className="disclaimer">Bazı bağlantılar CAPTCHA, giriş veya ek doğrulama gerektirebilir. Bu kontroller atlanmaz.</p>
    </section>
    <footer>LinkDrop · 0.1.0</footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<App/>);
