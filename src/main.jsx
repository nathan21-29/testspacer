import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownRight, ArrowRight, ChevronLeft, ChevronRight, CircleHelp, Download, FileText,
  FolderOpen, Grip, Layers2, List, LoaderCircle, LockKeyhole, Plus, ScanLine, Square, UploadCloud, X,
} from 'lucide-react';
import '@fontsource-variable/manrope';
import '@fontsource-variable/dm-sans';
import { activeMarkers, questionCount, quietCut } from './detection';
import { exampleWorksheet } from './example';
import './styles.css';

const defaultSettings = { space: 216, paper: 'blank', subparts: false, latex: true };
const spaces = [
  { value: 108, label: 'Short', detail: '1.5 in' },
  { value: 216, label: 'Standard', detail: '3 in' },
  { value: 360, label: 'Generous', detail: '5 in' },
];
const papers = [
  { value: 'blank', label: 'Blank', icon: Square },
  { value: 'ruled', label: 'Ruled', icon: List },
  { value: 'grid', label: 'Grid', icon: Grip },
];
let nextId = 0;
const id = () => String(++nextId);
const plural = (number, word) => number + ' ' + word + (number === 1 ? '' : 's');

function saveFile(data, filename, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function Brand() {
  return <a className="brand" href="#" aria-label="PenEstate home">
    <img src={import.meta.env.BASE_URL + 'penestate.svg'} alt="" width="34" height="34" />
    <span>PenEstate</span>
  </a>;
}

function HeroIllustration() {
  return <div className="hero-visual" aria-hidden="true">
    <div className="paper paper-before">
      <div className="paper-title">Algebra practice</div>
      <div className="paper-rule" />
      <p><b>1.</b> Solve for <i>x</i>.</p>
      <p className="paper-equation">3<i>x</i> + 7 = 22</p>
      <p><b>2.</b> Factor the expression.</p>
      <p className="paper-equation"><i>x</i>² + 5<i>x</i> + 6</p>
      <span className="paper-label">Original</span>
    </div>
    <span className="paper-arrow"><ArrowRight size={19} strokeWidth={2.1} /></span>
    <div className="paper paper-after">
      <div className="paper-title">Algebra practice</div>
      <div className="paper-rule" />
      <p><b>1.</b> Solve for <i>x</i>.</p>
      <p className="paper-equation">3<i>x</i> + 7 = 22</p>
      <div className="mock-writing"><i>x</i> = 5</div>
      <p><b>2.</b> Factor the expression.</p>
      <p className="paper-equation"><i>x</i>² + 5<i>x</i> + 6</p>
      <span className="paper-label">With writing space</span>
    </div>
  </div>;
}

function Settings({ settings, onChange, disabled }) {
  return <div className="settings">
    <fieldset disabled={disabled}>
      <legend>Space per question</legend>
      <div className="choices length-choices">
        {spaces.map(({ value, label, detail }) => <label className="choice length" key={value}>
          <input type="radio" name="space" value={value} checked={settings.space === value}
            onChange={() => onChange('space', value)} />
          <span>{label}<small>{detail}</small></span>
        </label>)}
      </div>
    </fieldset>
    <fieldset disabled={disabled}>
      <legend>Writing area</legend>
      <div className="choices">
        {papers.map(({ value, label, icon: Icon }) => <label className="choice paper-choice" key={value}>
          <input type="radio" name="paper" value={value} checked={settings.paper === value}
            onChange={() => onChange('paper', value)} />
          <span><Icon size={16} />{label}</span>
        </label>)}
      </div>
    </fieldset>
    <label className="toggle-row">
      <span>Add space for subquestions <small>Split written parts like (a) and (b).</small></span>
      <input type="checkbox" role="switch" checked={settings.subparts} disabled={disabled}
        onChange={(event) => onChange('subparts', event.target.checked)} />
    </label>
    <label className="toggle-row">
      <span>Typeset equations with LaTeX <small>Applies to supported equations in selectable text.</small></span>
      <input type="checkbox" role="switch" checked={settings.latex} disabled={disabled}
        onChange={(event) => onChange('latex', event.target.checked)} />
    </label>
  </div>;
}

function Modal({ title, className = '', children, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} aria-labelledby="modal-heading" className={className}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dialog-inner">
      <header className="dialog-header">
        <h2 id="modal-heading">{title}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={21} /></button>
      </header>
      {children}
    </div>
  </dialog>;
}

function Review({ entry, subparts, onClose, onPageChange }) {
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [previewError, setPreviewError] = useState(false);
  const holder = useRef(null);
  const info = entry.analysis.pages[index];
  const markers = activeMarkers(info, subparts);

  useEffect(() => {
    let live = true;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', 'Original PDF page ' + (index + 1));
    setPreviewError(false);
    setLoading(true);
    import('./pdf').then(({ previewPage }) => previewPage(entry.file, index, canvas)).then(() => {
      if (live) holder.current.replaceChildren(canvas);
    }).catch(() => {
      if (live) setPreviewError(true);
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => { live = false; };
  }, [entry.file, index]);

  function addMarker(fraction) {
    const position = Math.max(3, Math.min(info.height - 3, fraction * info.height));
    const cut = quietCut(info.ink, position, Math.max(2, position - 24), Math.min(info.height - 2, position + 3));
    const y = cut ?? position;
    if (markers.some((marker) => Math.abs(marker.y - y) < 5)) return;
    onPageChange(index, [...info.markers, { id: id() + '-manual', kind: 'manual', y, top: position, cut,
      label: 'Manual question start' }]);
  }

  function removeMarker(marker) {
    onPageChange(index, info.markers.filter(({ id: markerId }) => markerId !== marker.id));
  }

  return <Modal title="Review question starts" className="review-dialog" onClose={onClose}>
    <div className="review-toolbar">
      <span title={entry.file.name}>{entry.file.name}</span>
      <div className="pagination">
        <button type="button" className="icon-button" aria-label="Previous page" disabled={index === 0}
          onClick={() => setIndex(index - 1)}><ChevronLeft size={19} /></button>
        <span>Page {index + 1} of {entry.analysis.pages.length}</span>
        <button type="button" className="icon-button" aria-label="Next page"
          disabled={index === entry.analysis.pages.length - 1} onClick={() => setIndex(index + 1)}><ChevronRight size={19} /></button>
      </div>
    </div>
    <div className="review-body">
      <div className="review-preview">
        <div className="review-sheet" style={{ aspectRatio: info.width + '/' + info.height }}>
          <div ref={holder} className="review-canvas" />
          {(loading || previewError) && <div className="preview-message">
            {loading ? 'Loading page…' : 'The page preview could not be loaded.'}
          </div>}
          {!loading && !previewError && <>
            <div className="mark-area" aria-hidden="true" onClick={(event) => {
              const bounds = event.currentTarget.getBoundingClientRect();
              addMarker((event.clientY - bounds.top) / bounds.height);
            }} />
            {markers.map((marker, markerIndex) => <div key={marker.id} className="marker-line"
              style={{ top: (100 * marker.y / info.height) + '%' }} aria-hidden="true">
              <span>{markerIndex + 1}</span>
            </div>)}
          </>}
        </div>
      </div>
      <div className="review-sidebar">
        <h3>{plural(markers.length, 'start')} on this page</h3>
        <p>Tap just above a question to mark its start. Remove any incorrect marks below.</p>
        <form className="marker-form" onSubmit={(event) => {
          event.preventDefault();
          const value = Number(new FormData(event.currentTarget).get('position'));
          addMarker(value / 100);
          event.currentTarget.reset();
        }}>
          <label htmlFor="marker-position">Position from top (%)</label>
          <div>
            <input id="marker-position" name="position" type="number" min="1" max="99" step="0.1" required />
            <button type="submit" className="quiet-button"><Plus size={16} /> Add</button>
          </div>
        </form>
        <ol className="marker-list">
          {markers.map((marker, markerIndex) => <li key={marker.id}>
            <span className="marker-number">{markerIndex + 1}</span>
            <span className="marker-name">{marker.label}</span>
            <button type="button" className="icon-button" aria-label={'Remove start ' + (markerIndex + 1)}
              onClick={() => removeMarker(marker)}><X size={16} /></button>
          </li>)}
        </ol>
      </div>
    </div>
    <footer className="dialog-footer"><button type="button" className="primary-button" onClick={onClose}>Done</button></footer>
  </Modal>;
}

function App() {
  const [files, setFiles] = useState([]);
  const [settings, setSettings] = useState(defaultSettings);
  const [dragging, setDragging] = useState(false);
  const [loadingExample, setLoadingExample] = useState(false);
  const [review, setReview] = useState(null);
  const [help, setHelp] = useState(false);
  const [creating, setCreating] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [message, setMessage] = useState('');
  const fileInput = useRef(null);
  const dragDepth = useRef(0);
  const queue = useRef([]);
  const scanning = useRef(false);

  const eligible = files.filter((entry) => questionCount(entry.analysis, settings.subparts) > 0);
  const outputs = files.filter((entry) => entry.output);
  const outstanding = eligible.filter((entry) => !entry.output);
  const working = files.some((entry) => entry.status === 'reading' || entry.status === 'queued');
  const reviewEntry = files.find((entry) => entry.id === review);

  function updateFile(fileId, patch) {
    setFiles((previous) => previous.map((entry) => entry.id === fileId ? { ...entry, ...patch } : entry));
  }

  async function scanFiles() {
    if (scanning.current) return;
    scanning.current = true;
    let scanner;
    try {
      const { createScanner, inspectPdf } = await import('./pdf');
      scanner = createScanner();
      while (queue.current.length) {
        const entry = queue.current.shift();
        updateFile(entry.id, { status: 'reading', detail: 'Opening PDF…' });
        try {
          const analysis = await inspectPdf(entry.file, scanner, (detail) => updateFile(entry.id, { detail }));
          updateFile(entry.id, { analysis, status: 'ready', detail: '' });
        } catch (error) {
          const detail = error.name === 'PasswordException'
            ? 'This PDF is locked. Add an unlocked copy.'
            : 'This PDF could not be opened. Try another copy.';
          updateFile(entry.id, { status: 'error', detail });
        }
      }
    } catch {
      for (const entry of queue.current.splice(0)) {
        updateFile(entry.id, { status: 'error', detail: 'The PDF reader could not start. Reload PenEstate and try again.' });
      }
    } finally {
      scanning.current = false;
      await scanner?.close();
      if (queue.current.length) void scanFiles();
    }
  }

  function addFiles(selection) {
    if (creating) return;
    const pdfs = selection.filter((file) => /\.pdf$/i.test(file.name) || file.type === 'application/pdf');
    setMessage(pdfs.length === selection.length ? '' : 'Only PDF files can be added.');
    if (!pdfs.length) return;
    const entries = pdfs.map((file) => ({ file, id: id(), status: 'queued', detail: 'Waiting to read' }));
    setFiles((previous) => [...previous, ...entries]);
    queue.current.push(...entries);
    void scanFiles();
  }

  async function addExample() {
    setLoadingExample(true);
    try { addFiles([await exampleWorksheet()]); }
    catch { setMessage('The example could not be loaded. You can still choose a PDF.'); }
    finally { setLoadingExample(false); }
  }

  function changeSetting(name, value) {
    setSettings((previous) => ({ ...previous, [name]: value }));
    setFiles((previous) => previous.map((entry) => ({ ...entry, output: undefined, exportError: undefined })));
  }

  async function createCopies() {
    setCreating(true);
    setMessage('');
    try {
      const { makeSpacedPdf } = await import('./pdf');
      for (const entry of outstanding) {
        updateFile(entry.id, { exporting: true, exportError: undefined });
        try {
          const result = await makeSpacedPdf(entry.file, entry.analysis, settings);
          updateFile(entry.id, { ...result, exporting: false });
        } catch (error) {
          console.error(error);
          updateFile(entry.id, { exporting: false, exportError: 'This copy could not be created. Try exporting again.' });
        }
      }
    } catch {
      setMessage('The PDF exporter could not start. Reload PenEstate and try again.');
    } finally {
      setCreating(false);
    }
  }

  const outputName = (entry) => entry.file.name.replace(/\.pdf$/i, '') + ' - writing space.pdf';
  const download = (entry) => saveFile(entry.output, outputName(entry), 'application/pdf');

  async function downloadBatch() {
    setZipping(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const names = new Set();
      for (const entry of outputs) {
        const filename = outputName(entry).replace(/[\\/]/g, '_');
        let unique = filename;
        let suffix = 2;
        while (names.has(unique.toLowerCase())) {
          unique = filename.replace(/\.pdf$/, ' (' + suffix++ + ').pdf');
        }
        names.add(unique.toLowerCase());
        zip.file(unique, entry.output);
      }
      saveFile(await zip.generateAsync({ type: 'uint8array' }), 'PenEstate writing copies.zip', 'application/zip');
    } catch {
      setMessage('The ZIP could not be created. You can download each copy individually.');
    } finally {
      setZipping(false);
    }
  }

  function removeFile(fileId) {
    queue.current = queue.current.filter((entry) => entry.id !== fileId);
    setFiles((previous) => previous.filter((entry) => entry.id !== fileId));
  }

  return <>
    <header className="topbar">
      <div className="topbar-inner">
        <Brand />
        <button type="button" className="help-button" onClick={() => setHelp(true)}><CircleHelp size={17} /> How it works</button>
      </div>
    </header>
    <main className="shell">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title">Room to<br />work it out<span>.</span></h1>
          <p>Add writing space between questions in exam and worksheet PDFs.</p>
          <a href="#workspace" className="hero-link">Get started <ArrowDownRight size={17} /></a>
        </div>
        <HeroIllustration />
      </section>

      <section id="workspace" className="workspace" aria-label="Prepare your PDFs">
        <div className="workspace-panel file-panel">
          <div className="panel-heading">
            <div className="panel-icon"><Layers2 size={20} /></div>
            <div><h2>Your PDFs</h2><p>Add one file or a whole batch.</p></div>
          </div>
          <div className={'drop-zone' + (dragging ? ' is-dragging' : '') + (files.length ? ' compact' : '')}
            onDragEnter={(event) => {
              event.preventDefault();
              if (creating || !event.dataTransfer.types.includes('Files')) return;
              dragDepth.current++;
              setDragging(true);
            }}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = creating ? 'none' : 'copy'; }}
            onDragLeave={(event) => {
              event.preventDefault();
              dragDepth.current = Math.max(0, dragDepth.current - 1);
              if (!dragDepth.current) setDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              dragDepth.current = 0;
              addFiles(Array.from(event.dataTransfer.files));
            }}>
            <UploadCloud className="cloud-icon" size={files.length ? 24 : 30} strokeWidth={1.65} />
            <div className="drop-copy">
              <p>{dragging ? 'Drop your PDFs here' : 'Drag and drop PDFs'}</p>
              {!files.length && <span>or pick them from your device</span>}
            </div>
            <input ref={fileInput} type="file" accept=".pdf,application/pdf" multiple hidden
              onChange={(event) => { addFiles(Array.from(event.target.files)); event.target.value = ''; }} />
            <button className="choose-button" type="button" disabled={creating}
              onClick={() => fileInput.current.click()}><FolderOpen size={17} /> {files.length ? 'Add PDFs' : 'Choose PDFs'}</button>
          </div>

          {message && <p className="error-note" role="alert">{message}</p>}
          {files.length === 0 && <button type="button" className="example-button" onClick={addExample}
            disabled={loadingExample}><FileText size={15} />{loadingExample ? 'Loading example…' : 'Try an example worksheet'}<ArrowRight size={14} /></button>}
          {files.length > 0 && <ul className="file-list" aria-label="Added PDFs" aria-live="polite">
            {files.map((entry) => {
              const count = questionCount(entry.analysis, settings.subparts);
              return <li className="file-row" key={entry.id}>
                <span className="file-icon">{entry.status === 'reading' || entry.exporting
                  ? <LoaderCircle className="spinner" size={19} /> : <FileText size={19} />}</span>
                <div className="file-info">
                  <strong title={entry.file.name}>{entry.file.name}</strong>
                  {entry.status === 'ready' ? <span className={count ? '' : 'attention'}>
                    {entry.exporting ? 'Creating PDF…' : entry.output
                      ? (settings.latex ? 'Ready · ' + plural(entry.typeset, 'equation') + ' typeset' : 'Ready to download') : count
                      ? plural(count, 'question start') + ' · ' + plural(entry.analysis.pages.length, 'page')
                      : 'No starts found. Review to add them.'}
                  </span> : <span className={entry.status === 'error' ? 'attention' : ''}>{entry.detail}</span>}
                  {entry.analysis?.ocrFailed && <span className="attention">Some scans need manual review.</span>}
                  {entry.exportError && <span className="attention">{entry.exportError}</span>}
                </div>
                {entry.output && <button type="button" className="icon-button file-download"
                  onClick={() => download(entry)} aria-label={'Download ' + entry.file.name}><Download size={17} /></button>}
                {entry.status === 'ready' && <button type="button" className="review-button" disabled={creating}
                  aria-label={'Review ' + entry.file.name} onClick={() => setReview(entry.id)}>Review</button>}
                <button type="button" className="icon-button remove-button" disabled={creating}
                  aria-label={'Remove ' + entry.file.name} onClick={() => removeFile(entry.id)}><X size={17} /></button>
              </li>;
            })}
          </ul>}
        </div>

        <div className="workspace-panel settings-panel">
          <div className="panel-heading">
            <div className="panel-icon"><ScanLine size={20} /></div>
            <div><h2>Writing space</h2><p>Set how much room to add.</p></div>
          </div>
          <Settings settings={settings} onChange={changeSetting} disabled={creating} />
          <div className="export-area" aria-live="polite">
            {(outstanding.length > 0 || outputs.length === 0) && <button type="button" className="primary-button"
              disabled={!outstanding.length || creating || working} onClick={createCopies}>
              {creating ? <LoaderCircle className="spinner" size={18} /> : <ArrowRight size={18} />}
              {creating ? 'Creating writing copies…' : files.length > 1 ? 'Create spaced PDFs' : 'Create spaced PDF'}
            </button>}
            {outputs.length > 0 && <button type="button" className={'primary-button' + (outstanding.length ? ' secondary' : '')}
              disabled={creating || zipping} onClick={outputs.length === 1 ? () => download(outputs[0]) : downloadBatch}>
              {zipping ? <LoaderCircle className="spinner" size={18} /> : <Download size={18} />}
              {zipping ? 'Preparing ZIP…' : outputs.length === 1 ? 'Download PDF' : 'Download ' + outputs.length + ' PDFs as ZIP'}
            </button>}
            {eligible.length === 0 && <p className="export-hint">{working ? 'Finding question starts…' : files.length
              ? 'Mark question starts in a PDF to continue.' : 'Add a PDF to get started.'}</p>}
            {eligible.length > 0 && eligible.length < files.length && !working && <p className="export-hint">
              {plural(files.length - eligible.length, 'file')} still need{files.length - eligible.length === 1 ? 's' : ''} review or a new copy.
            </p>}
          </div>
        </div>
      </section>
      <footer className="footer"><LockKeyhole size={15} /> Your PDFs stay on this device.</footer>
    </main>

    {help && <Modal title="How PenEstate works" onClose={() => setHelp(false)}>
      <ol className="help-steps">
        <li><strong>Add PDFs</strong><p>Choose an exam or worksheet, or select several PDFs at once.</p></li>
        <li><strong>Review question starts</strong><p>PenEstate looks for numbered questions and reads scanned pages with English OCR. Detected multiple-choice questions keep their original spacing. Use Review to adjust question starts.</p></li>
        <li><strong>Create and download</strong><p>Pick the amount and style of writing space. PenEstate can typeset supported equations from selectable text with LaTeX and keeps other math as it appeared in the original. Open the downloaded copies in an iPad app that supports PDF markup.</p></li>
      </ol>
      <footer className="dialog-footer"><button type="button" className="primary-button" onClick={() => setHelp(false)}>Done</button></footer>
    </Modal>}
    {reviewEntry && <Review entry={reviewEntry} subparts={settings.subparts} onClose={() => setReview(null)}
      onPageChange={(index, markers) => {
        const pages = reviewEntry.analysis.pages.map((page, pageIndex) => pageIndex === index ? { ...page, markers } : page);
        updateFile(reviewEntry.id, { analysis: { ...reviewEntry.analysis, pages }, output: undefined, exportError: undefined });
      }} />}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
