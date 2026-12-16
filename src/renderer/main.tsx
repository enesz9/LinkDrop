
import React, { useMemo, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, Clipboard, Link2, LoaderCircle, X, Settings, KeyRound } from 'lucide-react';
import './style.css';

declare global {
  interface Window {
    linkdrop: {
      resolve: (url: string) => Promise<any>;
      copy: (value: string) => Promise<boolean>;
      open: (value: string) => Promise<boolean>;
      setApiKey: (key: string) => Promise<boolean>;
      hasApiKey: () => Promise<boolean>;
    };
  }
}

function App() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const [apiKey, setApiKey] = useState('');
  const [keySaved, setKeySaved] = useState(false);
  const [keyMessage, setKeyMessage] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    window.linkdrop.hasApiKey()
      .then(setKeySaved)
      .catch(() => setKeySaved(false));
  }, []);

  const host = useMemo(() => {
    try {
      return new URL(input.trim()).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }, [input]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();

    if (!input.trim() || busy) return;

    setBusy(true);
    setResult(null);
    setError('');
    setCopied(false);

    try {
      setResult(await window.linkdrop.resolve(input.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bir hata oluştu.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (result?.destination) {
      await window.linkdrop.copy(result.destination);
      setCopied(true);
    }
  }

  async function saveKey() {
    if (!apiKey.trim() || savingKey) return;

    setSavingKey(true);
    setKeyMessage('');

    try {
      await window.linkdrop.setApiKey(apiKey.trim());
      setApiKey('');
      setKeySaved(true);
      setKeyMessage('API anahtarı güvenli şekilde kaydedildi.');
    } catch (err) {
      setKeyMessage(
        err instanceof Error ? err.message : 'Anahtar kaydedilemedi.'
      );
    } finally {
      setSavingKey(false);
    }
  }

  return (
    <main className="app">
      <header className="header">
        <div className="brand">
          <Link2 size={19} />
          <span>LinkDrop</span>
        </div>

        <button
          className="clear"
          onClick={() => setShowSettings(!showSettings)}
          title="Ayarlar"
        >
          <Settings size={18} />
        </button>
      </header>

      <section className="content">
        {showSettings ? (
          <>
            <h1>API Ayarları</h1>
            <p className="intro">
              Harici servis bağlantısı için API anahtarını buradan kaydedebilirsin.
            </p>

            <div className="supported">
              <strong>
                <KeyRound size={15} /> BypassLinks API
              </strong>

              <span>
                API anahtarı bilgisayarında şifrelenerek saklanır.
              </span>

              <span>
                Durum: {keySaved ? 'API anahtarı kayıtlı' : 'Henüz anahtar eklenmedi'}
              </span>
            </div>

            <form
              className="form"
              onSubmit={e => {
                e.preventDefault();
                saveKey();
              }}
            >
              <div className="input-row">
                <input
                  type="password"
                  value={apiKey}
                  onChange={e => {
                    setApiKey(e.target.value);
                    setKeyMessage('');
                  }}
                  placeholder="Yeni API anahtarını gir"
                  autoComplete="new-password"
                />
              </div>

              <button
                className="submit"
                type="submit"
                disabled={!apiKey.trim() || savingKey}
              >
                {savingKey ? 'Kaydediliyor...' : 'Anahtarı güvenli kaydet'}
              </button>
            </form>

            {keyMessage && <div className="message">{keyMessage}</div>}

            <button
              className="open"
              style={{ marginTop: 14, height: 34, padding: '0 12px', cursor: 'pointer' }}
              onClick={() => setShowSettings(false)}
            >
              Ana ekrana dön
            </button>
          </>
        ) : (
          <>
            <h1>Bağlantıyı çöz</h1>
            <p className="intro">
              Kısa bağlantıyı aşağıya yapıştır, hedef adresi bulalım.
            </p>

            <form onSubmit={submit} className="form">
              <div className="input-row">
                <input
                  value={input}
                  onChange={e => {
                    setInput(e.target.value);
                    setResult(null);
                    setError('');
                  }}
                  placeholder="https://..."
                  autoFocus
                />

                <button
                  type="button"
                  className="clear"
                  onClick={() => {
                    setInput('');
                    setResult(null);
                    setError('');
                  }}
                  title="Temizle"
                >
                  <X size={16} />
                </button>
              </div>

              <button
                className="submit"
                disabled={!input.trim() || busy}
                type="submit"
              >
                {busy ? (
                  <>
                    <LoaderCircle className="spin" size={16} />
                    İşleniyor...
                  </>
                ) : (
                  'Bağlantıyı çöz'
                )}
              </button>
            </form>

            {host && (
              <p className="host">
                Algılanan adres: <strong>{host}</strong>
              </p>
            )}

            {error && <div className="message error">{error}</div>}

            {result && (
              <div className={`result ${result.ok ? 'success' : 'error'}`}>
                <div className="result-title">
                  {result.ok ? <Check size={17} /> : <X size={17} />}
                  <strong>
                    {result.ok ? 'İşlem tamamlandı' : 'Bağlantı çözümlenemedi'}
                  </strong>
                </div>

                <p>{result.message}</p>

                {result.destination && (
                  <>
                    <div className="destination">{result.destination}</div>
                    <div className="actions">
                      <button onClick={copy} className="copy">
                        {copied ? <Check size={15} /> : <Clipboard size={15} />}
                        {copied ? 'Kopyalandı' : 'Kopyala'}
                      </button>

                      <button
                        onClick={async () => {
                          try {
                            await window.linkdrop.open(result.destination);
                          } catch (err) {
                            setError(
                              err instanceof Error
                                ? err.message
                                : 'Bağlantı açılamadı.'
                            );
                          }
                        }}
                        className="open"
                      >
                        Bağlantıyı aç
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="supported">
              <strong>Şu an desteklenen kısa bağlantılar</strong>
              <span>
                Bitly, TinyURL, t.co, is.gd, v.gd ve seçili diğer kısaltıcılar.
              </span>
              <span className="not-supported">
                Linkvertise, LootLabs ve Work.ink henüz etkin değil.
              </span>
            </div>

            <p className="disclaimer">
              Bazı bağlantılar CAPTCHA, giriş veya ek doğrulama gerektirebilir.
            </p>
          </>
        )}
      </section>

      <footer>LinkDrop · 0.1.0</footer>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
