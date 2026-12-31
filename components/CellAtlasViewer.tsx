import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { mountCellAtlas } from '../cell-atlas-app/src/main';

export default function CellAtlasViewer() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!rootRef.current || unavailable) return;
    try {
      return mountCellAtlas(rootRef.current);
    } catch {
      setUnavailable(true);
    }
  }, [unavailable]);

  if (unavailable) {
    return (
      <div className="atlasUnavailable" role="status">
        <h2>The 3D cell viewer couldn’t start</h2>
        <p>
          This viewer needs WebGL. Try enabling hardware acceleration in your
          browser or opening it in another browser. You can still explore the
          biology lessons.
        </p>
        <div>
          <button type="button" onClick={() => setUnavailable(false)}>
            Try again
          </button>
          <Link href="/resources">Explore biology lessons →</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="atlasApp" ref={rootRef} tabIndex={-1}>
      <header className="topbar">
        <div className="brand" aria-label="Cell Atlas">
          <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
          <span className="brand-copy"><strong>CELL ATLAS</strong><small>AN INTERACTIVE EXPLORER</small></span>
        </div>
        <div className="topbar-center"><span className="live-dot" /> Eukaryotic cell <span className="topbar-divider">/</span> Animal cell</div>
        <div className="topbar-actions">
          <button className="quiet-button" id="labels-toggle" type="button" aria-pressed="true"><span className="button-icon">⌗</span> Labels <span className="toggle-state">On</span></button>
          <button className="quiet-button" id="reset-view" type="button"><span className="button-icon">↺</span> Reset view</button>
        </div>
      </header>
      <div className="workspace">
        <aside className="left-panel panel">
          <div className="panel-heading"><div><div className="eyebrow">EXPLORE THE CELL</div><h2>Cell structures</h2></div><span className="count-pill">13</span></div>
          <label className="search-box"><span className="search-icon">⌕</span><input id="organelle-search" type="search" placeholder="Find a structure…" autoComplete="off" /><kbd>/</kbd></label>
          <div className="organelles-scroll"><div className="category-label">CELL ORGANELLES</div><div id="organelle-list" className="organelles-list" /><div className="category-label support-label">CELL SUPPORT &amp; TRANSPORT</div><div id="support-list" className="organelles-list" /></div>
          <div className="left-footer"><span className="footer-dot" /> Select an item to inspect its function</div>
        </aside>
        <section className="viewer-panel" aria-label="Interactive 3D cell viewer">
          <div className="viewer-topline"><div className="view-title"><span className="view-kicker">3D MODEL</span><span className="view-separator">·</span><span id="view-selection">Whole cell</span></div><div className="viewer-tools"><button className="round-tool" id="zoom-out" type="button" aria-label="Zoom out">−</button><button className="round-tool" id="zoom-in" type="button" aria-label="Zoom in">+</button><button className="round-tool" id="fullscreen" type="button" aria-label="Toggle full screen">⛶</button></div></div>
          <div id="canvas-wrap" className="canvas-wrap"><div className="canvas-background-glow" /><div id="three-canvas" className="three-canvas" /><div id="loading-cover" className="loading-cover"><div className="loader" /><span>Building cell model…</span></div><div className="viewer-hint"><span className="mouse-icon">⌖</span><span>Drag to rotate <i /> Scroll to zoom <i /> Click to inspect</span></div><div className="scale-note">SCHEMATIC MODEL <span>·</span> NOT TO SCALE</div></div>
          <div className="viewer-bottomline"><div className="model-description"><span className="model-indicator" />Animal cell · transparent-shell view</div><div className="bottom-actions"><button id="show-all" className="text-button" type="button">Show all structures</button><span className="bottom-divider" /><button id="explore-random" className="text-button" type="button">Surprise me ↗</button></div></div>
        </section>
        <aside className="right-panel panel" aria-live="polite"><div className="detail-header"><div className="eyebrow">STRUCTURE DETAILS</div><span className="detail-index" id="detail-index">01 / 13</span></div><div className="detail-content" id="detail-content"><div className="detail-symbol" id="detail-symbol">◉</div><div className="detail-category" id="detail-category">NUCLEAR ORGANELLE</div><h2 id="detail-title">Nucleus</h2><p className="detail-lead" id="detail-lead">The cell’s information center, where most of its genetic material is stored and used to direct cellular activity.</p><div className="detail-rule" /><section className="detail-section"><h3><span className="section-mark">01</span> What it does</h3><p id="detail-function">The nucleus houses DNA and regulates gene expression. It helps coordinate processes such as growth, metabolism, and cell division.</p></section><section className="detail-section"><h3><span className="section-mark">02</span> Structure</h3><p id="detail-structure">A double-membrane nuclear envelope surrounds chromatin and the nucleolus. Nuclear pores control traffic between the nucleus and cytoplasm.</p></section><div className="fact-card" id="fact-card"><span className="fact-label">DID YOU KNOW</span><p id="detail-fact">The nuclear envelope is continuous with the membrane of the endoplasmic reticulum.</p></div></div><div className="detail-footer"><span id="detail-color" className="color-key" /><span id="detail-color-name">Lavender · Nuclear compartment</span></div></aside>
      </div>
      <div className="site-footer"><span>CELL ATLAS <span className="footer-sep">/</span> LEARN THE PARTS. SEE THE WHOLE.</span><span>Educational schematic · Human cell biology</span></div>
    </div>
  );
}
