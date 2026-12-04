import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MessageCircle, Plus, LayoutGrid, PanelsTopLeft, Trash2, RefreshCw,
  LogOut, Bell, ShieldCheck, Smartphone, MoreHorizontal, Search, Pin, Eye, EyeOff, SlidersHorizontal, LockKeyhole
} from "lucide-react";

type Mode = "switch" | "grid";

export default function App() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("switch");
  const [panelIds, setPanelIds] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [privacy, setPrivacy] = useState<PrivacySettings>({
    enabled: false, blurNames: true, blurMessages: true, blurPreviews: true,
    blurAvatars: false, blurMedia: false, hoverReveal: true, intensity: 6
  });
  const [menuId, setMenuId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const hostRef = useRef<HTMLDivElement>(null);

  const selected = accounts.find(a => a.id === selectedId) || accounts[0] || null;
  const sortedAccounts = useMemo(
    () => [...accounts].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))),
    [accounts]
  );
  const filtered = useMemo(
    () => sortedAccounts.filter(a => a.name.toLowerCase().includes(search.toLowerCase())),
    [sortedAccounts, search]
  );

  const updateNativeLayout = useCallback(() => {
    const rect = hostRef.current?.getBoundingClientRect();
    const payload: LayoutPayload = {
      mode,
      selectedId: selected?.id || null,
      panelIds: panelIds.filter(id => accounts.some(a => a.id === id)).slice(0, 4),
      rect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null
    };
    window.multiDesk.updateLayout(payload);
  }, [mode, selected?.id, panelIds, accounts]);

  useEffect(() => {
    window.multiDesk.getPrivacySettings().then(setPrivacy);
    window.multiDesk.listAccounts().then(items => {
      setAccounts(items);
      setSelectedId(items[0]?.id || null);
      setPanelIds(items.slice(0, 4).map(a => a.id));
    });
  }, []);

  useEffect(() => {
    // WebContentsView is a native layer above the React window. Hide it while
    // HTML dialogs are open so the add-account form remains clickable.
    const dialogOpen = showAdd || showAbout || showPrivacy;
    window.multiDesk.setViewsVisible(!dialogOpen);
    if (!dialogOpen) requestAnimationFrame(updateNativeLayout);
  }, [showAdd, showAbout, showPrivacy, updateNativeLayout]);

  useEffect(() => {
    const frame = requestAnimationFrame(updateNativeLayout);
    const observer = new ResizeObserver(updateNativeLayout);
    if (hostRef.current) observer.observe(hostRef.current);
    const off = window.multiDesk.onWindowResized(updateNativeLayout);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); off(); };
  }, [updateNativeLayout, mode, selectedId]);

  async function updatePrivacy(patch: Partial<PrivacySettings>) {
    const next = { ...privacy, ...patch };
    setPrivacy(next);
    const saved = await window.multiDesk.setPrivacySettings(next);
    setPrivacy(saved);
  }

  async function addAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const updated = await window.multiDesk.addAccount(name);
    setAccounts(updated);
    const newest = updated[updated.length - 1];
    setSelectedId(newest.id);
    setPanelIds(prev => [...prev, newest.id].slice(-4));
    setName("");
    setShowAdd(false);
    setMode("switch");
  }

  async function togglePin(account: Account) {
    const updated = await window.multiDesk.togglePin(account.id);
    setAccounts(updated);
    setMenuId(null);
  }

  async function removeAccount(account: Account) {
    if (!confirm(`Hapus akun "${account.name}" dari WA MultiDesk? Sesi login lokal akun ini juga akan dihapus.`)) return;
    const updated = await window.multiDesk.removeAccount(account.id);
    setAccounts(updated);
    setSelectedId(prev => prev === account.id ? (updated[0]?.id || null) : prev);
    setPanelIds(prev => prev.filter(id => id !== account.id));
    setMenuId(null);
  }

  function togglePanel(id: string) {
    setPanelIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id].slice(-4));
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><MessageCircle size={21} fill="currentColor" /></div>
          <div><div className="brand-name">WA MultiDesk</div><div className="brand-sub">MULTI ACCOUNT WORKSPACE</div></div>
        </div>

        <div className="sidebar-label-row">
          <span className="sidebar-label">AKUN WHATSAPP</span>
          <span className="count">{accounts.length}</span>
        </div>
        <div className="search-wrap">
          <Search size={15} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari akun..." />
        </div>

        <div className="account-list">
          {filtered.map((account, index) => (
            <div key={account.id} className={`account-row ${selected?.id === account.id && mode === "switch" ? "active" : ""}`}>
              <button className="account-select" onClick={() => { setSelectedId(account.id); setMode("switch"); }}>
                <div className="avatar">{account.name.slice(0, 1).toUpperCase()}</div>
                <div className="account-meta">
                  <span className="account-name">{account.pinned && <Pin size={11} className="pinned-mark" fill="currentColor" />}{account.name}</span>
                  <span className="account-status"><i /> Session tersimpan</span>
                </div>
              </button>
              <button className="icon-button tiny" title="Opsi akun" onClick={() => setMenuId(menuId === account.id ? null : account.id)}>
                <MoreHorizontal size={17} />
              </button>
              {menuId === account.id && (
                <div className="account-menu">
                  <button onClick={() => togglePin(account)}><Pin size={14}/> {account.pinned ? "Lepas pin" : "Pin ke paling atas"}</button>
                  <button onClick={() => { window.multiDesk.reloadAccount(account.id); setMenuId(null); }}><RefreshCw size={14}/> Muat ulang</button>
                  <button onClick={() => { window.multiDesk.logoutAccount(account.id); setMenuId(null); }}><LogOut size={14}/> Buka ulang WhatsApp</button>
                  <button className="danger" onClick={() => removeAccount(account)}><Trash2 size={14}/> Hapus akun</button>
                </div>
              )}
            </div>
          ))}
          {filtered.length === 0 && <div className="empty-small">{accounts.length ? "Akun tidak ditemukan." : "Belum ada akun WhatsApp."}</div>}
        </div>

        <button className="add-account" onClick={() => setShowAdd(true)}><Plus size={17}/> Tambah akun</button>

        <div className="sidebar-bottom">
          <div className="privacy-card">
            <ShieldCheck size={17}/>
            <div><strong>Session terpisah</strong><span>Data login tiap akun disimpan lokal.</span></div>
          </div>
          <button className="about-link" onClick={() => setShowPrivacy(true)}>
            <span className="about-link-icon"><Eye size={13}/></span><span>Privacy Mode</span>
            <span className={`privacy-state ${privacy.enabled ? "on" : ""}`}>{privacy.enabled ? "ON" : "OFF"}</span>
          </button>
          <button className="about-link" onClick={() => setShowAbout(true)}>
            <span className="about-link-icon">i</span><span>About WA MultiDesk</span>
          </button>
          <div className="user-footer"><div className="user-dot">A</div><div><strong>WA MultiDesk by AzharyDev</strong><span>Version 0.1.4</span></div></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="page-heading">
            <div className="eyebrow">WORKSPACE / WHATSAPP</div>
            <h1>{mode === "grid" ? "Multi Panel" : (selected?.name || "Workspace")}</h1>
          </div>
          <div className="top-actions">
            <div className="secure-indicator"><span/> WhatsApp Web</div>
            <button className={`mode-button ${mode === "switch" ? "selected" : ""}`} onClick={() => setMode("switch")} title="Mode switch"><PanelsTopLeft size={16}/> Switch</button>
            <button className={`mode-button ${mode === "grid" ? "selected" : ""}`} onClick={() => { setMode("grid"); if (!panelIds.length) setPanelIds(accounts.slice(0,4).map(a=>a.id)); }} title="Mode 4 panel"><LayoutGrid size={16}/> 4 Panel</button>
          </div>
        </header>

        {mode === "grid" && (
          <div className="panel-toolbar">
            <span>Pilih maksimal 4 akun untuk ditampilkan</span>
            <div className="panel-pills">
              {accounts.map(a => (
                <button key={a.id} onClick={() => togglePanel(a.id)} className={panelIds.includes(a.id) ? "pill active" : "pill"}>
                  {panelIds.includes(a.id) && <span>✓</span>}{a.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <section className="web-area">
          <div className="web-host" ref={hostRef}>
            {accounts.length === 0 ? (
              <div className="welcome">
                <div className="welcome-icon"><MessageCircle size={34}/></div>
                <h2>Semua percakapan, satu tempat.</h2>
                <p>Tambahkan akun WhatsApp untuk mulai menggunakan WA MultiDesk.</p>
                <button className="primary-button" onClick={() => setShowAdd(true)}><Plus size={17}/> Tambah akun pertama</button>
                <div className="welcome-note"><ShieldCheck size={15}/> Login dilakukan langsung melalui WhatsApp Web resmi.</div>
              </div>
            ) : mode === "grid" && panelIds.filter(id => accounts.some(a => a.id === id)).length === 0 ? (
              <div className="empty-panel"><LayoutGrid size={28}/><strong>Belum ada akun dipilih</strong><span>Pilih akun dari daftar di atas untuk menampilkannya.</span></div>
            ) : null}
          </div>
        </section>

        <footer className="statusbar">
          <div><span className="status-dot"/> {accounts.length} akun terdaftar</div>
          <div><Bell size={13}/> Notifikasi mengikuti izin WhatsApp Web</div>
          <div><Smartphone size={13}/> Chromium session isolated</div>
        </footer>
      </main>


      {showPrivacy && (
        <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowPrivacy(false); }}>
          <section className="modal privacy-modal">
            <div className="about-brand">
              <div className="modal-icon"><Eye size={21}/></div>
              <div><div className="about-kicker">WORKSPACE PROTECTION</div><h2>Privacy Mode</h2><div className="about-byline">Atur bagian WhatsApp yang ingin disamarkan</div></div>
            </div>
            <div className="privacy-master">
              <div><strong>Aktifkan Privacy Mode</strong><span>Pengaturan berlaku untuk semua akun WhatsApp di aplikasi ini.</span></div>
              <button className={`switch-control ${privacy.enabled ? "checked" : ""}`} onClick={() => updatePrivacy({enabled: !privacy.enabled})} aria-label="Aktifkan Privacy Mode"><i/></button>
            </div>
            <div className="privacy-options">
              <label className="privacy-option"><span><strong>Nama kontak</strong><small>Samarkan nama di daftar chat dan header percakapan</small></span><input type="checkbox" checked={privacy.blurNames} onChange={e=>updatePrivacy({blurNames:e.target.checked})}/></label>
              <label className="privacy-option"><span><strong>Isi pesan</strong><small>Samarkan teks pesan di ruang percakapan</small></span><input type="checkbox" checked={privacy.blurMessages} onChange={e=>updatePrivacy({blurMessages:e.target.checked})}/></label>
              <label className="privacy-option"><span><strong>Preview chat</strong><small>Samarkan cuplikan pesan di daftar chat</small></span><input type="checkbox" checked={privacy.blurPreviews} onChange={e=>updatePrivacy({blurPreviews:e.target.checked})}/></label>
              <label className="privacy-option"><span><strong>Foto profil</strong><small>Samarkan avatar kontak</small></span><input type="checkbox" checked={privacy.blurAvatars} onChange={e=>updatePrivacy({blurAvatars:e.target.checked})}/></label>
              <label className="privacy-option"><span><strong>Media</strong><small>Samarkan gambar dan video di percakapan</small></span><input type="checkbox" checked={privacy.blurMedia} onChange={e=>updatePrivacy({blurMedia:e.target.checked})}/></label>
              <label className="privacy-option"><span><strong>Hover untuk melihat</strong><small>Arahkan kursor ke elemen blur untuk melihat sementara</small></span><input type="checkbox" checked={privacy.hoverReveal} onChange={e=>updatePrivacy({hoverReveal:e.target.checked})}/></label>
            </div>
            <div className="intensity-control">
              <div><strong>Intensitas blur</strong><span>{privacy.intensity}px</span></div>
              <input type="range" min="2" max="16" value={privacy.intensity} onChange={e=>updatePrivacy({intensity:Number(e.target.value)})}/>
              <div className="range-labels"><small>Halus</small><small>Kuat</small></div>
            </div>
            <div className="privacy-footnote"><LockKeyhole size={13}/> Pengaturan disimpan secara lokal di perangkat ini.</div>
            <div className="modal-actions"><button type="button" className="primary-button" onClick={() => setShowPrivacy(false)}>Selesai</button></div>
          </section>
        </div>
      )}

      {showAbout && (
        <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowAbout(false); }}>
          <section className="modal about-modal">
            <div className="about-brand">
              <div className="modal-icon"><MessageCircle size={21}/></div>
              <div><div className="about-kicker">ABOUT THE APP</div><h2>WA MultiDesk</h2><div className="about-byline">by <strong>AzharyDev</strong></div></div>
            </div>
            <p>WA MultiDesk adalah aplikasi desktop yang membantu kamu membuka dan mengelola beberapa sesi WhatsApp Web resmi dalam satu workspace Windows. Setiap akun memiliki session browser terpisah, dengan mode switch dan tampilan hingga empat panel.</p>
            <div className="about-info">
              <div><strong>Open source</strong><span>Source code tersedia untuk dipelajari, diperiksa, dan dikembangkan melalui GitHub AzharyDev.</span></div>
              <div><strong>Privasi session</strong><span>Data akun dan session browser disimpan secara lokal di perangkat ini. WA MultiDesk tidak mengirim atau menyimpan session ke server milik AzharyDev.</span></div>
              <div><strong>WhatsApp resmi</strong><span>Aplikasi membuka web.whatsapp.com. Login dan penggunaan tetap mengikuti sistem serta ketentuan WhatsApp/Meta.</span></div>
            </div>
            <button className="github-button" onClick={() => window.multiDesk.openGithub()}>
              <span className="github-mark">GH</span> Lihat GitHub AzharyDev <span>↗</span>
            </button>
            <div className="about-disclaimer">WA MultiDesk bukan produk resmi atau afiliasi WhatsApp / Meta.</div>
            <div className="modal-actions"><button type="button" className="primary-button" onClick={() => setShowAbout(false)}>Mengerti</button></div>
          </section>
        </div>
      )}

      {showAdd && (
        <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowAdd(false); }}>
          <form className="modal" onSubmit={addAccount}>
            <div className="modal-icon"><Plus size={21}/></div>
            <h2>Tambah akun WhatsApp</h2>
            <p>Beri nama agar kamu mudah membedakan akun. Setelah dibuat, scan QR WhatsApp Web pada panel utama.</p>
            <label>Nama akun</label>
            <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Contoh: WhatsApp Kerja" maxLength={32}/>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setShowAdd(false)}>Batal</button>
              <button type="submit" className="primary-button" disabled={!name.trim()}><Plus size={16}/> Buat akun</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
