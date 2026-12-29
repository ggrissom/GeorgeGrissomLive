"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import styles from "./record-site.module.css";

type EventRow = {
  id: string;
  title: string;
  startsAt: string;
  endsAt?: string | null;
  venueName: string;
  location?: string | null;
  city?: string | null;
  state?: string | null;
  notes?: string | null;
};

type PlayerSeason = "Counterfist Archive" | "From the Setlist" | "A Taste For Crow";

type Track = {
  id: string;
  slug?: string | null;
  title: string;
  seasons: PlayerSeason[];
  purchaseSku?: string | null;
  purchasePriceCents?: number | null;
  purchased?: boolean;
};

type AlbumPreorder = {
  sku: string;
  title: string;
  priceCents: number;
  enabled: boolean;
  purchased: boolean;
  includedTrackSkus?: string[];
};
type CartItem = { sku: string; title: string; priceCents: number; kind: string };

type SiteContent = {
  heroLead: string;
  heroProof: string;
  bookingEyebrow: string;
  bookingHeading: string;
  bookingIntro: string;
  storyIntro: string;
  counterfistHeading: string;
  counterfistBody: string;
  setlistHeading: string;
  setlistBody: string;
  crowHeading: string;
  crowBody: string;
};

const wave = [34,52,44,72,62,38,58,78,46,66,84,54,42,74,91,66,48,70,55,81,63,44,73,88,51,69,39,76,58,83,47,72,93,60,42,67,79,53,70,86,46,61,77,55,89,64,48,74,58,82,45,68,90,57,41,73,85,52,62,76,49,71,87,56];

export default function SiteShell({
  initialEvents,
  tracks,
  albumPreorder,
  siteContent,
  defaultTrackId,
  calendarWebcalUrl,
  googleCalendarSubscribeUrl
}: {
  initialEvents: EventRow[];
  tracks: Track[];
  albumPreorder: AlbumPreorder | null;
  siteContent: SiteContent;
  defaultTrackId?: string | null;
  calendarWebcalUrl: string;
  googleCalendarSubscribeUrl: string;
}) {
  const [activeTrack, setActiveTrack] = useState(() => {
    const configuredIndex = defaultTrackId
      ? tracks.findIndex(track => track.id === defaultTrackId)
      : -1;
    if (configuredIndex >= 0) return configuredIndex;

    const fallbackIndex = tracks.findIndex(track => track.slug === "what-a-shame");
    return fallbackIndex >= 0 ? fallbackIndex : 0;
  });
  const [playing, setPlaying] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | PlayerSeason>(() => {
    const configured = defaultTrackId
      ? tracks.find(track => track.id === defaultTrackId)
      : null;
    if (configured?.seasons.includes("From the Setlist")) return "From the Setlist";
    if (configured?.seasons.includes("A Taste For Crow")) return "A Taste For Crow";
    return "From the Setlist";
  });
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState("0:00");
  const [duration, setDuration] = useState("0:00");
  const [bookingStatus, setBookingStatus] = useState("");
  const [purchaseStatus, setPurchaseStatus] = useState("");
  const [checkoutSku, setCheckoutSku] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartNotice, setCartNotice] = useState("");
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem("gg_cart") || "[]"); if (Array.isArray(saved)) setCart(saved); } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem("gg_cart", JSON.stringify(cart)); } catch {} }, [cart]);
  const cartTotal = cart.reduce((sum, item) => sum + item.priceCents, 0);
  const inCart = (sku: string) => cart.some(item => item.sku === sku);
  function addToCart(item: CartItem) {
    if (inCart(item.sku)) { setCartNotice(`${item.title} is already in your cart.`); setCartOpen(true); return; }
    const album = albumPreorder && inCart(albumPreorder.sku) ? albumPreorder : null;
    if (album && (album.includedTrackSkus || []).includes(item.sku)) {
      setCartNotice(`⚠ ${album.title} already includes ${item.title} — not added, so you don't pay twice.`);
      setCartOpen(true); return;
    }
    let next = [...cart, item];
    if (albumPreorder && item.sku === albumPreorder.sku) {
      const included = albumPreorder.includedTrackSkus || [];
      const removed = next.filter(i => included.includes(i.sku));
      if (removed.length) {
        next = next.filter(i => !included.includes(i.sku));
        setCartNotice(`⚠ Album includes ${removed.map(i => i.title).join(", ")} — removed the single${removed.length>1?"s":""} so you don't pay twice.`);
      } else setCartNotice("");
    } else setCartNotice("");
    setCart(next); setCartOpen(true);
  }
  function removeFromCart(sku: string) { setCart(cart.filter(item => item.sku !== sku)); }
  async function checkoutCart() {
    if (!cart.length) return;
    setCheckoutSku("cart"); setPurchaseStatus("");
    try {
      const response = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ skus: cart.map(i => i.sku) }) });
      const result = await response.json().catch(() => ({}));
      if (response.ok && result.checkoutUrl) { window.location.assign(result.checkoutUrl); return; }
      setPurchaseStatus(result.error || "Checkout could not be started.");
    } catch { setPurchaseStatus("Checkout could not be started."); }
    finally { setCheckoutSku(null); }
  }
  const artwork = (title: string) => {
    let h = 0; for (const c of title) h = (h * 31 + c.charCodeAt(0)) % 360;
    return { background: `linear-gradient(135deg,hsl(${h} 75% 42%),hsl(${(h+70)%360} 80% 24%))` };
  };
  const initials = (title: string) => title.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoplayAfterTrackChangeRef = useRef(false);

  const playableTracks = useMemo(
    () => tracks.filter(track =>
      track.seasons.includes("From the Setlist") || track.seasons.includes("A Taste For Crow")
    ),
    [tracks]
  );

  const current = tracks[activeTrack];

  const visibleTracks = useMemo(() => {
    if (filter === "Counterfist Archive") return [];
    const q = query.trim().toLowerCase();
    return playableTracks.filter(track => {
      const playlistMatch = filter === "all" || track.seasons.includes(filter);
      const textMatch = !q || track.title.toLowerCase().includes(q);
      return playlistMatch && textMatch;
    });
  }, [playableTracks, query, filter]);

  const upcoming = useMemo(
    () => initialEvents
      .filter(event => new Date(event.endsAt || event.startsAt).getTime() >= Date.now() && !/^(busy|live show)$/i.test(event.title.trim()))
      .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))
      .slice(0, 6),
    [initialEvents]
  );



  useEffect(() => {
    const pauseForBackground = () => {
      const audio = audioRef.current;
      if (!audio) return;
      if (document.hidden || !document.hasFocus()) {
        audio.pause();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) pauseForBackground();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", pauseForBackground);
    window.addEventListener("blur", pauseForBackground);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", pauseForBackground);
      window.removeEventListener("blur", pauseForBackground);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (filter === "Counterfist Archive") {
      audio.pause();
      setPlaying(false);
      return;
    }

    if (visibleTracks.length && (!current || !visibleTracks.some(track => track.id === current.id))) {
      audio.pause();
      setPlaying(false);
      const next = visibleTracks[0];
      const index = tracks.findIndex(track => track.id === next.id);
      if (index >= 0) setActiveTrack(index);
    }
  }, [filter, query, visibleTracks, current, tracks]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const update = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setProgress((audio.currentTime / audio.duration) * 100);
        setElapsed(formatTime(audio.currentTime));
        setDuration(formatTime(audio.duration));
      }
    };
    const ended = () => nextTrack();
    const pause = () => setPlaying(false);
    const play = () => setPlaying(true);

    audio.addEventListener("timeupdate", update);
    audio.addEventListener("loadedmetadata", update);
    audio.addEventListener("ended", ended);
    audio.addEventListener("pause", pause);
    audio.addEventListener("play", play);

    return () => {
      audio.removeEventListener("timeupdate", update);
      audio.removeEventListener("loadedmetadata", update);
      audio.removeEventListener("ended", ended);
      audio.removeEventListener("pause", pause);
      audio.removeEventListener("play", play);
    };
  });

  useEffect(() => {
    if (!autoplayAfterTrackChangeRef.current) return;
    const audio = audioRef.current;
    if (!audio || filter === "Counterfist Archive") {
      autoplayAfterTrackChangeRef.current = false;
      return;
    }

    autoplayAfterTrackChangeRef.current = false;
    audio.load();
    audio.play().catch(() => setPlaying(false));
  }, [activeTrack, filter]);

  function trackAudioSrc(track: Track) {
    return `/api/public-audio/${encodeURIComponent(track.id)}`;
  }

  function activateAndPlay(index: number) {
    if (index < 0 || index >= tracks.length) return;

    const audio = audioRef.current;
    if (index === activeTrack) {
      if (!audio || filter === "Counterfist Archive") return;
      audio.currentTime = 0;
      audio.play().catch(() => setPlaying(false));
      return;
    }

    const target = tracks[index];
    setProgress(0);
    setElapsed("0:00");
    setDuration("0:00");

    if (audio && filter !== "Counterfist Archive") {
      // Switch the media element to the selected track synchronously inside
      // the click/tap handler. Deferring load()+play() to an effect after
      // setState loses the user-gesture context on mobile Safari, which can
      // leave the first/default track loaded instead of the selected one.
      // React then re-renders with this same src, so it does not reload.
      autoplayAfterTrackChangeRef.current = false;
      audio.pause();
      audio.src = trackAudioSrc(target);
      audio.load();
      audio.play().catch(() => setPlaying(false));
    } else {
      autoplayAfterTrackChangeRef.current = true;
    }
    setActiveTrack(index);
  }

  function selectTrack(track: Track) {
    const index = tracks.findIndex(item => item.id === track.id);
    activateAndPlay(index);
  }

  async function startCheckout(sku: string) {
    setCheckoutSku(sku);
    setPurchaseStatus("");

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sku })
      });
      const result = await response.json().catch(() => ({}));

      if (response.ok && result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }

      if (result.demoMode) {
        setPurchaseStatus("Checkout is not configured yet.");
      } else {
        setPurchaseStatus(result.error || "Checkout could not be started.");
      }
    } catch {
      setPurchaseStatus("Checkout could not be started.");
    } finally {
      setCheckoutSku(null);
    }
  }

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio || filter === "Counterfist Archive" || !current) return;
    if (audio.paused) {
      // Never resume a stale/default track after a selection change.
      const expectedSrc = trackAudioSrc(current);
      if (!audio.src.endsWith(expectedSrc)) {
        audio.src = expectedSrc;
        audio.load();
      }
      audio.play().catch(() => setPlaying(false));
    } else audio.pause();
  }

  function moveInVisibleQueue(direction: 1 | -1) {
    if (!visibleTracks.length) return;
    const currentVisibleIndex = current
      ? visibleTracks.findIndex(track => track.id === current.id)
      : -1;
    const base = currentVisibleIndex >= 0 ? currentVisibleIndex : 0;
    const nextVisibleIndex = (base + direction + visibleTracks.length) % visibleTracks.length;
    const target = visibleTracks[nextVisibleIndex];
    const globalIndex = tracks.findIndex(track => track.id === target.id);
    activateAndPlay(globalIndex);
  }

  function previousTrack() {
    moveInVisibleQueue(-1);
  }

  function nextTrack() {
    moveInVisibleQueue(1);
  }

  function seek(percent: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = audio.duration * (percent / 100);
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBookingStatus("Sending…");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const response = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        phone: form.get("phone"),
        date: form.get("date"),
        venue: form.get("venue"),
        location: form.get("location"),
        eventType: form.get("eventType"),
        audience: form.get("audience"),
        budget: form.get("budget"),
        message: form.get("message")
      })
    });

    if (response.ok) {
      const result = await response.json().catch(() => ({}));
      let emailed = result.notificationStatus === "sent";
      if (!emailed) {
        // FormSubmit rejects server-side requests from the hosting provider
        // (403), so send the email notification from the visitor's browser,
        // which carries the real site referer. The inquiry is already saved
        // to the database by the API call above either way.
        try {
          const notify = await fetch("https://formsubmit.co/ajax/ea1125e631439050e7557602a4547857", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              _subject: "IMPORTANT — New GeorgeGrissom.com Booking Inquiry",
              _template: "table",
              _captcha: "false",
              _replyto: form.get("email") || "",
              name: form.get("name") || "Unknown",
              email: form.get("email") || "Not provided",
              phone: form.get("phone") || "Not provided",
              requested_date: form.get("date") || "Not provided",
              venue_event: form.get("venue") || "Not provided",
              city_location: form.get("location") || "Not provided",
              event_type: form.get("eventType") || "Not provided",
              estimated_audience: form.get("audience") || "Not provided",
              budget_fee_range: form.get("budget") || "Not provided",
              message: form.get("message") || "Not provided"
            })
          });
          const notifyResult = await notify.json().catch(() => ({}));
          emailed = notify.ok && String(notifyResult.success) === "true";
        } catch { /* inquiry is saved; email is best-effort */ }
      }
      setBookingStatus(emailed
        ? "Inquiry received. Email notification sent."
        : "Inquiry received.");
      formElement.reset();
    } else {
      setBookingStatus("Could not send. Try again in a moment.");
    }
  }

  return (
    <div className={styles.site}>
      <audio
        ref={audioRef}
        playsInline
        src={current && filter !== "Counterfist Archive"
          ? `/api/public-audio/${encodeURIComponent(current.id)}`
          : undefined}
        preload="metadata"
      />

      <aside className={styles.rail} aria-label="Site navigation">
        <a className={styles.railMark} href="#home" aria-label="George Grissom home">GG</a>
        <nav>
          <a href="#home" title="Home">⌂</a>
          <a href="#music" title="Music" aria-label="Music"><svg width="28" height="26" viewBox="0 0 28 26" fill="none" aria-hidden="true"><path d="M2 13C3 13 3 8 5 8S7 18 9 18 11 4 13 4 15 22 17 22 19 8 21 8 23 18 25 18 25 13 26 13" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" /></svg></a>
          <a href="#shows" title="Shows">▦</a>
          <a href="#promo" title="Promo" aria-label="Promo">▷</a>
          <a href="#booking" title="Booking">＋</a>
          <a href="#story" title="Story">◇</a>
        </nav>
        <button type="button" className={styles.cartRailButton} onClick={() => setCartOpen(true)} aria-label={`Open cart, ${cart.length} items`}>
          🛒{cart.length > 0 && <span className={styles.cartBadge}>{cart.length}</span>}
        </button>
      </aside>

      <main className={styles.main}>
        <section id="home" className={styles.hero}>
          <div className={styles.heroTexture} />
          <div className={styles.heroContent}>
            <p className={styles.kicker}>SEATTLE · SONGWRITER · PERFORMER</p>
            <h1>George<br />Grissom</h1>
            <p className={styles.lead}>{siteContent.heroLead}</p>
            <div className={styles.actions}>
              <a href="#music" className={styles.primary}>Listen Now</a>
              <a href="#shows" className={styles.secondary}>Shows</a>
              <a href="#booking" className={styles.secondary}>Book George</a>
            </div>
          </div>
          <div className={styles.heroMonogram} aria-hidden="true">
            <span>G</span><span>G</span>
          </div>
        </section>

        <section id="music" className={`${styles.section} ${styles.musicSection}`}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>LISTEN</p>
              <h2>Music</h2>
            </div>
            <p>
              {filter === "Counterfist Archive"
                ? "Counterfist releases are linked out for listening."
                : `${visibleTracks.length} songs in this view. The player stays inside the playlist you select.`}
            </p>
          </div>

          <div className={styles.musicTools}>
            <div className={styles.filters}>
              <button className={filter === "From the Setlist" ? styles.activeFilter : ""} onClick={() => setFilter("From the Setlist")}>From the Setlist</button>
              <button className={filter === "A Taste For Crow" ? styles.activeFilter : ""} onClick={() => setFilter("A Taste For Crow")}>A Taste For Crow</button>
              <button className={filter === "Counterfist Archive" ? styles.activeFilter : ""} onClick={() => setFilter("Counterfist Archive")}>Counterfist Archive</button>
              <button className={filter === "all" ? styles.activeFilter : ""} onClick={() => setFilter("all")}>ALL</button>
            </div>
            {filter !== "Counterfist Archive" && (
              <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search visible tracks" aria-label="Search visible tracks" />
            )}
          </div>

          {filter !== "Counterfist Archive" && albumPreorder && (
            <div className={`${styles.purchaseCard} ${inCart(albumPreorder.sku) ? styles.purchaseCardAdded : ""}`}>
              <div className={styles.cardArtwork} style={artwork(albumPreorder.title)} aria-hidden="true"><span>{initials(albumPreorder.title)}</span><small>♪ ALBUM</small></div>
              <div>
                <span>DIGITAL PRE-ORDER · COMPLETE ALBUM</span>
                <strong>{albumPreorder.title}</strong>
                <p>Pre-order the finished mastered album. Includes the individual songs below — adding the album removes those singles from your cart so you never pay twice.</p>
                <b className={styles.cardPrice}>${(albumPreorder.priceCents / 100).toFixed(2)}</b>
              </div>
              {albumPreorder.purchased ? (
                <span className={styles.preorderConfirmed}>Pre-ordered ✓</span>
              ) : inCart(albumPreorder.sku) ? (
                <div className={styles.cardActions}>
                  <span className={styles.addedIndicator}>✓ Added to Cart</span>
                  <button type="button" className={styles.removeButton} onClick={() => removeFromCart(albumPreorder.sku)}>Remove</button>
                </div>
              ) : (
                <button type="button" className={styles.addCartButton} disabled={!albumPreorder.enabled}
                  onClick={() => addToCart({ sku: albumPreorder.sku, title: albumPreorder.title, priceCents: albumPreorder.priceCents, kind: "album" })}>
                  🛒 Add to Cart
                </button>
              )}
            </div>
          )}
          {typeof window !== "undefined" && new URLSearchParams(window.location.search).has("store-test") && (
            <div className={styles.digitalOffer}>
              <div>
                <span>STORE TEST</span>
                <strong>Store Test</strong>
                <p>Checkout test only — not a song, no download. $0.50.</p>
              </div>
              {inCart("store-test") ? (
                <div className={styles.cardActions}><span className={styles.addedIndicator}>✓ Added to Cart</span>
                <button type="button" className={styles.removeButton} onClick={() => removeFromCart("store-test")}>Remove</button></div>
              ) : (
                <button type="button" className={styles.addCartButton} onClick={() => addToCart({ sku: "store-test", title: "Store Test", priceCents: 50, kind: "test" })}>🛒 Add to Cart · $0.50</button>
              )}
            </div>
          )}
          {purchaseStatus && <p className={styles.purchaseStatus}>{purchaseStatus}</p>}
          {filter !== "Counterfist Archive" && (
            <p className={styles.purchaseStatus}>
              Digital purchases are licensed for personal use. <a href="/terms/digital-music">Digital Music License &amp; Purchase Terms →</a>
            </p>
          )}

          {filter === "Counterfist Archive" ? (
            <div className={styles.releaseStrip}>
              <article>
                <span>2001</span><strong>Chiral</strong><p>Counterfist</p>
                <div className={styles.serviceLinks} aria-label="Listen to Chiral">
                  <a className={styles.serviceLink} href="https://music.apple.com/us/album/chiral/156372683" target="_blank" rel="noreferrer" aria-label="Chiral on Apple Music">
                    <img src="https://cdn.simpleicons.org/applemusic/101726" alt="" aria-hidden="true" />
                    <em>Apple Music</em>
                  </a>
                  <a className={styles.serviceLink} href="https://music.amazon.com/albums/B0014MZOOA" target="_blank" rel="noreferrer" aria-label="Chiral on Amazon Music">
                    <img src="https://cdn.simpleicons.org/amazonmusic/101726" alt="" aria-hidden="true" />
                    <em>Amazon Music</em>
                  </a>
                  <a className={styles.serviceLink} href="https://open.spotify.com/album/0uIyAu42KZ8s4tAOd3tJTw" target="_blank" rel="noreferrer" aria-label="Chiral on Spotify">
                    <img src="https://cdn.simpleicons.org/spotify/101726" alt="" aria-hidden="true" />
                    <em>Spotify</em>
                  </a>
                </div>
              </article>
              <article>
                <span>2008</span><strong>Vertical Mile</strong><p>Counterfist</p>
                <div className={styles.serviceLinks} aria-label="Listen to Vertical Mile">
                  <a className={styles.serviceLink} href="https://music.apple.com/us/album/vertical-mile/281859479" target="_blank" rel="noreferrer" aria-label="Vertical Mile on Apple Music">
                    <img src="https://cdn.simpleicons.org/applemusic/101726" alt="" aria-hidden="true" />
                    <em>Apple Music</em>
                  </a>
                  <a className={styles.serviceLink} href="https://music.amazon.com/albums/B001B85JV0" target="_blank" rel="noreferrer" aria-label="Vertical Mile on Amazon Music">
                    <img src="https://cdn.simpleicons.org/amazonmusic/101726" alt="" aria-hidden="true" />
                    <em>Amazon Music</em>
                  </a>
                  <a className={styles.serviceLink} href="https://open.spotify.com/album/4NtQ8p7GN8aZH0JjkFqh4f" target="_blank" rel="noreferrer" aria-label="Vertical Mile on Spotify">
                    <img src="https://cdn.simpleicons.org/spotify/101726" alt="" aria-hidden="true" />
                    <em>Spotify</em>
                  </a>
                </div>
              </article>
              <article>
                <span>2011</span><strong>Give Up the Ghost</strong><p>Counterfist EP</p>
                <div className={styles.serviceLinks} aria-label="Listen to Give Up the Ghost">
                  <a className={styles.serviceLink} href="https://music.apple.com/us/album/give-up-the-ghost-ep/1063852643" target="_blank" rel="noreferrer" aria-label="Give Up the Ghost on Apple Music">
                    <img src="https://cdn.simpleicons.org/applemusic/101726" alt="" aria-hidden="true" />
                    <em>Apple Music</em>
                  </a>
                  <a className={styles.serviceLink} href="https://music.amazon.com/albums/B018UFQR58" target="_blank" rel="noreferrer" aria-label="Give Up the Ghost on Amazon Music">
                    <img src="https://cdn.simpleicons.org/amazonmusic/101726" alt="" aria-hidden="true" />
                    <em>Amazon Music</em>
                  </a>
                  <a className={styles.serviceLink} href="https://open.spotify.com/album/7fIv8iii2eePrvHd3ANECb" target="_blank" rel="noreferrer" aria-label="Give Up the Ghost on Spotify">
                    <img src="https://cdn.simpleicons.org/spotify/101726" alt="" aria-hidden="true" />
                    <em>Spotify</em>
                  </a>
                </div>
              </article>
            </div>
          ) : (
            <div className={styles.trackGrid}>
              {visibleTracks.map((track, visibleIndex) => {
                const index = tracks.findIndex(item => item.id === track.id);
                const selected = index === activeTrack;
                const tag = filter !== "all"
                  ? (filter === "From the Setlist" ? "SETLIST" : "CROW")
                  : track.seasons
                      .filter(season => season !== "Counterfist Archive")
                      .map(season => season === "From the Setlist" ? "SETLIST" : "CROW")
                      .join(" / ");
                return (
                  <div key={track.id} className={`${styles.trackPurchaseRow} ${track.purchaseSku && inCart(track.purchaseSku) ? styles.purchaseCardAdded : ""}`}>
                    <button className={selected ? styles.trackActive : styles.track} onClick={() => selectTrack(track)}>
                      <span className={styles.trackArtwork} style={artwork(track.title)} aria-hidden="true">{initials(track.title)}</span>
                      <span className={styles.trackIndex}>{String(visibleIndex + 1).padStart(2, "0")}</span>
                      <span className={styles.trackTitle}>{track.title}</span>
                      <span className={styles.trackEra}>{tag}</span>
                    </button>
                    {track.purchaseSku && track.slug && (
                      track.purchased ? (
                        <a className={styles.buyWav} href={`/api/download/${encodeURIComponent(track.slug)}`}>
                          Download WAV
                        </a>
                      ) : inCart(track.purchaseSku) ? (
                        <div className={styles.cardActions}>
                          <span className={styles.addedIndicator}>✓ Added to Cart</span>
                          <button type="button" className={styles.removeButton} onClick={() => removeFromCart(track.purchaseSku!)}>Remove</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className={styles.addCartButton}
                          onClick={() => addToCart({ sku: track.purchaseSku!, title: track.title, priceCents: track.purchasePriceCents || 200, kind: "track" })}
                        >
                          🛒 Add to Cart · ${((track.purchasePriceCents || 200) / 100).toFixed(2)}
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section id="shows" className={styles.showSection}>
          <div className={styles.showGlow} />
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>LIVE</p>
              <h2>Upcoming shows</h2>
            </div>
            <p>Public dates from George&apos;s performance calendar.</p>
          </div>

          <div className={styles.events}>
            {upcoming.length === 0 && (
              <article className={styles.emptyEvent}>
                <span>NEW DATES</span>
                <h3>More shows are being added.</h3>
                <a href="#booking">Book a date →</a>
              </article>
            )}
            {upcoming.map(event => (
              <article className={styles.eventCard} key={event.id}>
                <time>
                  <strong>{new Date(event.startsAt).toLocaleDateString("en-US", { day: "2-digit", timeZone: "America/Los_Angeles" })}</strong>
                  <span>{new Date(event.startsAt).toLocaleDateString("en-US", { month: "short", timeZone: "America/Los_Angeles" }).toUpperCase()}</span>
                </time>
                <div>
                  <h3>{event.title}</h3>
                  <span><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location || [event.venueName, event.city, event.state].filter(Boolean).join(", "))}`} target="_blank" rel="noreferrer">{event.location || [event.venueName, event.city, event.state].filter(Boolean).join(", ")} ↗</a></span>
                </div>
                <span className={styles.eventTime}>{new Date(event.startsAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" })}{event.endsAt && <> – {new Date(event.endsAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" })}</>} PT</span>
              </article>
            ))}
          </div>

          <div className={styles.showCalendarTools}>
            <div>
              <a className={styles.calendarSubscribe} href={calendarWebcalUrl}>Subscribe to calendar</a>
              <a
                className={styles.calendarSubscribeSecondary}
                href={googleCalendarSubscribeUrl}
                target="_blank"
                rel="noreferrer"
              >
                Google Calendar ↗
              </a>
            </div>
          </div>
        </section>

        <section id="promo" className={styles.section}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>WATCH</p>
              <h2>Promo</h2>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1rem" }}>
            <iframe
              title="George Grissom promotional video"
              src="https://www.facebook.com/plugins/video.php?height=476&href=https%3A%2F%2Fwww.facebook.com%2Freel%2F967531306441006%2F&show_text=true&width=271&t=0"
              width={271}
              height={591}
              style={{ border: "none", overflow: "hidden", maxWidth: "100%" }}
              scrolling="no"
              loading="lazy"
              allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
              allowFullScreen
            />
            <a className={styles.secondary} href="https://www.facebook.com/reel/967531306441006/" target="_blank" rel="noreferrer">Watch on Facebook ↗</a>
          </div>
        </section>

        <section id="booking" className={styles.bookingSection}>
          <div className={styles.bookingIntro}>
            <p className={styles.kicker}>{siteContent.bookingEyebrow}</p>
            <h2>{siteContent.bookingHeading}</h2>
            <p>{siteContent.bookingIntro}</p>
          </div>

          <form className={styles.bookingForm} onSubmit={submitBooking}>
            <label>Name<input name="name" required /></label>
            <label>Email<input name="email" type="email" required /></label>
            <label>Phone<input name="phone" type="tel" required /></label>
            <label>Date<input name="date" type="date" /></label>
            <label>Venue / event<input name="venue" /></label>
            <label>City / location<input name="location" /></label>
            <label>Event type<input name="eventType" placeholder="Venue, private event, winery…" /></label>
            <label>Estimated audience<input name="audience" /></label>
            <label>Budget / fee range<input name="budget" /></label>
            <label className={styles.fullField}>Tell me about the gig<textarea name="message" rows={5} /></label>
            <div className={styles.formFooter}>
              <button className={styles.primary} type="submit">Send inquiry</button>
              <span>{bookingStatus}</span>
            </div>
          </form>
        </section>

        <section id="story" className={styles.section}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.kicker}>THE STORY SO FAR</p>
              <h2>Three currents, still moving</h2>
            </div>
            <p>{siteContent.storyIntro}</p>
          </div>

          <div className={styles.chapterGrid}>
            <article className={styles.chapter}>
              <span className={styles.chapterNo}>01</span>
              <p className={styles.chapterLabel}>COUNTERFIST</p>
              <h3>{siteContent.counterfistHeading}</h3>
              <p>{siteContent.counterfistBody}</p>
              <p className={styles.storyContext}>{siteContent.heroProof}</p>
              <div className={styles.textLinks}>
                <a href="https://music.apple.com/us/artist/counterfist/449060552" target="_blank" rel="noreferrer">Apple Music ↗</a>
                <a href="https://open.spotify.com/artist/0v55V86JsnB0FjvSlfkHzW" target="_blank" rel="noreferrer">Spotify ↗</a>
              </div>
            </article>

            <article className={styles.chapter}>
              <span className={styles.chapterNo}>02</span>
              <p className={styles.chapterLabel}>FROM THE SETLIST</p>
              <h3>{siteContent.setlistHeading}</h3>
              <p>{siteContent.setlistBody}</p>
              <a className={styles.inlineCta} href="#music">Hear the recordings →</a>
            </article>

            <article className={styles.chapter}>
              <span className={styles.chapterNo}>03</span>
              <p className={styles.chapterLabel}>A TASTE FOR CROW</p>
              <h3>{siteContent.crowHeading}</h3>
              <p>{siteContent.crowBody}</p>
              <a className={styles.inlineCta} href="#shows">See upcoming dates →</a>
            </article>
          </div>
        </section>

        <footer className={styles.footer}>
          <strong>GEORGE GRISSOM</strong>
          <span>Seattle, Washington</span>
          <div>
            <a href="#music">Music</a>
            <a href="#shows">Shows</a>
            <a href="#promo">Promo</a>
            <a href="#booking">Booking</a>
            <a href="/terms/digital-music">Digital License</a>
            <a href="/admin/login">Admin</a>
          </div>
          <small>© {new Date().getFullYear()} George Grissom</small>
        </footer>
      </main>

      <button type="button" className={styles.cartFab} onClick={() => setCartOpen(true)} aria-label={`Open cart, ${cart.length} items, total $${(cartTotal/100).toFixed(2)}`}>
        🛒 Cart{cart.length > 0 && <span className={styles.cartBadge}>{cart.length}</span>}{cart.length > 0 && <b>${(cartTotal/100).toFixed(2)}</b>}
      </button>
      {cartOpen && (
        <div className={styles.cartOverlay} role="dialog" aria-modal="true" aria-label="Shopping cart" onClick={() => setCartOpen(false)}>
          <aside className={styles.cartPanel} onClick={event => event.stopPropagation()}>
            <header><h2>🛒 Your Cart ({cart.length})</h2>
              <button type="button" className={styles.cartClose} onClick={() => setCartOpen(false)} aria-label="Close cart">✕</button></header>
            {cartNotice && <p className={styles.cartNotice} role="status">{cartNotice}</p>}
            {cart.length === 0 ? <p className={styles.cartEmpty}>Your cart is empty. Add a song or the album and check out once for everything.</p> : (
              <ul className={styles.cartItems}>
                {cart.map(item => (
                  <li key={item.sku}>
                    <span className={styles.trackArtwork} style={artwork(item.title)} aria-hidden="true">{initials(item.title)}</span>
                    <div><strong>{item.title}</strong><small>{item.kind === "album" ? "Complete album pre-order" : item.kind === "test" ? "Checkout test" : "Lossless WAV download"}</small></div>
                    <b>${(item.priceCents/100).toFixed(2)}</b>
                    <button type="button" className={styles.removeButton} onClick={() => removeFromCart(item.sku)} aria-label={`Remove ${item.title} from cart`}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
            <div className={styles.cartTotal}><span>Total</span><strong>${(cartTotal/100).toFixed(2)}</strong></div>
            {purchaseStatus && <p className={styles.cartNotice} role="alert">{purchaseStatus}</p>}
            <button type="button" className={styles.checkoutButton} disabled={!cart.length || checkoutSku === "cart"} onClick={checkoutCart}>
              {checkoutSku === "cart" ? "Opening secure checkout…" : `Checkout · $${(cartTotal/100).toFixed(2)}`}
            </button>
            <div className={styles.cartFooterButtons}>
              <button type="button" onClick={() => setCartOpen(false)}>Continue Shopping</button>
              <button type="button" className={styles.removeButton} disabled={!cart.length} onClick={() => { setCart([]); setCartNotice(""); }}>Clear Cart</button>
            </div>
            <small className={styles.cartFine}>One secure Stripe payment for everything in the cart. Apple Pay and cards accepted.</small>
          </aside>
        </div>
      )}

      {filter !== "Counterfist Archive" && current && visibleTracks.length > 0 && (
        <div className={styles.player} aria-label="Music player">
          <div className={styles.playerIdentity}>
            <span className={styles.playerMark}>GG</span>
            <div><strong>{current.title}</strong><small>{filter === "all" ? current.seasons.filter(season => season !== "Counterfist Archive").join(" · ") : filter}</small></div>
          </div>

          <div className={styles.controls}>
            <button onClick={previousTrack} aria-label="Previous visible track">‹</button>
            <button className={`${styles.playButton} ${!playing ? styles.playPrompt : ""}`} onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>{playing ? "Ⅱ" : "▶"}</button>
            <button onClick={nextTrack} aria-label="Next visible track">›</button>
          </div>

          <div className={styles.wave} onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect();
            seek(((event.clientX - rect.left) / rect.width) * 100);
          }}>
            {wave.map((height, index) => (
              <i key={index} style={{ height: `${height}%` }} className={(index / wave.length) * 100 <= progress ? styles.wavePlayed : ""} />
            ))}
          </div>

          <div className={styles.time}><span>{elapsed}</span><b>/</b><span>{duration}</span></div>
        </div>
      )}
    </div>
  );
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}
