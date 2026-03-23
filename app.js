/* ═══════════════════════════════════════════════════════════
   CodeFlow Editor — app.js
   Full-featured VS Code-inspired PWA code editor
   ═══════════════════════════════════════════════════════════ */

'use strict';

// ─────────────────────────────────────────
//  GLOBAL STATE
// ─────────────────────────────────────────
const App = {
  files:         [],      // Array<FileObj>
  tabs:          [],      // Array<fileId>
  activeTab:     null,    // fileId | null
  editor:        null,    // Monaco editor instance
  editorModels:  {},      // fileId -> Monaco ITextModel
  db:            null,    // IDBDatabase
  theme:         'dark',
  fontSize:      14,
  minimap:       false,
  wordWrap:      false,
  sidebarOpen:   true,
  unsaved:       new Set(),  // fileIds with unsaved content
  contextTarget: null,       // fileId for right-click context
  _renameTarget: null,
  _autoSaveTimer: null,
  _toastTimer:    null,
};

// ─────────────────────────────────────────
//  LANGUAGE / ICON MAPS
// ─────────────────────────────────────────
const LANG_MAP = {
  js: 'javascript', jsx: 'javascript', mjs: 'javascript',
  ts: 'typescript', tsx: 'typescript',
  py: 'python',
  html: 'html', htm: 'html',
  css: 'css', scss: 'scss', sass: 'scss', less: 'css',
  json: 'json', jsonc: 'json',
  md: 'markdown', mdx: 'markdown',
  xml: 'xml', svg: 'xml',
  cpp: 'cpp', cc: 'cpp', cxx: 'cpp', 'c++': 'cpp',
  c: 'c', h: 'c',
  java: 'java',
  sh: 'shell', bash: 'shell', zsh: 'shell',
  sql: 'sql',
  php: 'php',
  rb: 'ruby',
  go: 'go',
  rs: 'rust',
  swift: 'swift',
  kt: 'kotlin', kts: 'kotlin',
  cs: 'csharp',
  r: 'r',
  yaml: 'yaml', yml: 'yaml',
  toml: 'plaintext',
  txt: 'plaintext',
  log: 'plaintext',
  env: 'plaintext',
};

const FILE_ICONS = {
  js: '🟨', jsx: '⚛️', mjs: '🟨',
  ts: '🔷', tsx: '⚛️',
  py: '🐍',
  html: '🌐', htm: '🌐',
  css: '🎨', scss: '🎨', sass: '🎨', less: '🎨',
  json: '📋', jsonc: '📋',
  md: '📝', mdx: '📝',
  xml: '📄', svg: '🖼️',
  cpp: '⚙️', cc: '⚙️', cxx: '⚙️',
  c: '⚙️', h: '📄',
  java: '☕',
  sh: '💻', bash: '💻', zsh: '💻',
  sql: '🗄️',
  php: '🐘',
  rb: '💎',
  go: '🔵',
  rs: '🦀',
  swift: '🍎',
  kt: '🟣',
  cs: '🟩',
  yaml: '⚙️', yml: '⚙️',
  toml: '⚙️',
  txt: '📄', log: '📄', env: '🔐',
};

const LANG_LABELS = {
  javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python',
  html: 'HTML', css: 'CSS', scss: 'SCSS', json: 'JSON',
  markdown: 'Markdown', xml: 'XML', cpp: 'C++', c: 'C',
  java: 'Java', shell: 'Shell', sql: 'SQL', php: 'PHP',
  ruby: 'Ruby', go: 'Go', rust: 'Rust', swift: 'Swift',
  kotlin: 'Kotlin', csharp: 'C#', r: 'R', yaml: 'YAML',
  plaintext: 'Plain Text',
};

// Boilerplate templates for new files
const TEMPLATES = {
  '.py':   '# Python\n\ndef main():\n    print("Hello, World!")\n\nif __name__ == "__main__":\n    main()\n',
  '.js':   '// JavaScript\n\nconst greet = (name) => {\n  console.log(`Hello, ${name}!`);\n};\n\ngreet("World");\n',
  '.ts':   '// TypeScript\n\nconst greet = (name: string): void => {\n  console.log(`Hello, ${name}!`);\n};\n\ngreet("World");\n',
  '.html': '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Document</title>\n  <style>\n    body {\n      font-family: sans-serif;\n      margin: 0;\n      padding: 20px;\n    }\n  </style>\n</head>\n<body>\n  <h1>Hello, World!</h1>\n</body>\n</html>\n',
  '.css':  '/* Stylesheet */\n\n* {\n  box-sizing: border-box;\n  margin: 0;\n  padding: 0;\n}\n\nbody {\n  font-family: -apple-system, BlinkMacSystemFont, sans-serif;\n  color: #1a1a1a;\n}\n',
  '.scss': '// SCSS Stylesheet\n\n$primary: #58a6ff;\n$font-stack: -apple-system, sans-serif;\n\nbody {\n  font-family: $font-stack;\n  color: darken($primary, 40%);\n}\n',
  '.cpp':  '#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    cout << "Hello, World!" << endl;\n    return 0;\n}\n',
  '.c':    '#include <stdio.h>\n\nint main() {\n    printf("Hello, World!\\n");\n    return 0;\n}\n',
  '.java': 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, World!");\n    }\n}\n',
  '.sh':   '#!/bin/bash\n\necho "Hello, World!"\n',
  '.json': '{\n  "name": "my-project",\n  "version": "1.0.0",\n  "description": ""\n}\n',
  '.md':   '# Title\n\nA short description.\n\n## Section\n\nContent goes here.\n',
  '.sql':  '-- SQL Query\n\nSELECT *\nFROM table_name\nWHERE condition = true\nORDER BY id DESC\nLIMIT 10;\n',
  '.yaml': '# YAML Configuration\n\nname: my-project\nversion: 1.0.0\n\nconfig:\n  debug: false\n  port: 3000\n',
};

// ─────────────────────────────────────────
//  UTILS
// ─────────────────────────────────────────
function getExt(filename) {
  const parts = filename.split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : '';
}

function getLang(filename) {
  return LANG_MAP[getExt(filename)] || 'plaintext';
}

function getIcon(filename) {
  return FILE_ICONS[getExt(filename)] || '📄';
}

function getLangLabel(filename) {
  const lang = getLang(filename);
  return LANG_LABELS[lang] || lang.charAt(0).toUpperCase() + lang.slice(1);
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function escHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getTemplate(filename) {
  const ext = '.' + getExt(filename);
  return TEMPLATES[ext] || '';
}

// ─────────────────────────────────────────
//  IndexedDB
// ─────────────────────────────────────────
const DB_NAME    = 'codeflow-editor';
const DB_VERSION = 2;

async function initDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('files')) {
        db.createObjectStore('files', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };

    req.onsuccess  = (e) => resolve(e.target.result);
    req.onerror    = ()  => reject(req.error);
    req.onblocked  = ()  => reject(new Error('DB blocked'));
  });
}

async function dbGetAll(store) {
  return new Promise((resolve, reject) => {
    const tx  = App.db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

async function dbPut(store, obj) {
  return new Promise((resolve, reject) => {
    const tx  = App.db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).put(obj);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

async function dbDelete(store, key) {
  return new Promise((resolve, reject) => {
    const tx  = App.db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).delete(key);
    req.onsuccess = () => resolve();
    req.onerror   = () => reject(req.error);
  });
}

async function dbGet(store, key) {
  return new Promise((resolve, reject) => {
    const tx  = App.db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

// Save session state
function persistSession() {
  if (!App.db) return;
  dbPut('settings', { key: 'tabs',      value: App.tabs      });
  dbPut('settings', { key: 'activeTab', value: App.activeTab });
  dbPut('settings', { key: 'theme',     value: App.theme     });
  dbPut('settings', { key: 'fontSize',  value: App.fontSize  });
  dbPut('settings', { key: 'minimap',   value: App.minimap   });
  dbPut('settings', { key: 'wordWrap',  value: App.wordWrap  });
}

// ─────────────────────────────────────────
//  MONACO INITIALIZATION
// ─────────────────────────────────────────
function initMonaco() {
  return new Promise((resolve) => {
    require(['vs/editor/editor.main'], () => {

      // ── Custom Dark Theme ──
      monaco.editor.defineTheme('cf-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [
          { token: 'comment',          foreground: '6e7681', fontStyle: 'italic' },
          { token: 'comment.doc',      foreground: '8b949e', fontStyle: 'italic' },
          { token: 'keyword',          foreground: 'ff7b72' },
          { token: 'keyword.control',  foreground: 'ff7b72', fontStyle: 'bold' },
          { token: 'string',           foreground: 'a5d6ff' },
          { token: 'string.escape',    foreground: '79c0ff' },
          { token: 'number',           foreground: '79c0ff' },
          { token: 'type',             foreground: 'ffa657' },
          { token: 'class',            foreground: 'ffa657' },
          { token: 'function',         foreground: 'd2a8ff' },
          { token: 'variable',         foreground: 'e6edf3' },
          { token: 'variable.predefined', foreground: 'ff7b72' },
          { token: 'constant',         foreground: '79c0ff' },
          { token: 'operator',         foreground: 'ff7b72' },
          { token: 'tag',              foreground: '7ee787' },
          { token: 'attribute.name',   foreground: 'ffa657' },
          { token: 'attribute.value',  foreground: 'a5d6ff' },
          { token: 'delimiter',        foreground: '8b949e' },
        ],
        colors: {
          'editor.background':                  '#0d1117',
          'editor.foreground':                  '#e6edf3',
          'editorLineNumber.foreground':         '#3d444d',
          'editorLineNumber.activeForeground':   '#8b949e',
          'editor.selectionBackground':          '#264f78',
          'editor.selectionHighlightBackground': '#254566',
          'editor.wordHighlightBackground':      '#254566',
          'editor.lineHighlightBackground':      '#161b22',
          'editor.lineHighlightBorder':          '#00000000',
          'editorCursor.foreground':             '#58a6ff',
          'editorCursor.background':             '#0d1117',
          'editor.inactiveSelectionBackground':  '#21262d',
          'editorIndentGuide.background1':        '#21262d',
          'editorIndentGuide.activeBackground1':  '#30363d',
          'editorWidget.background':             '#161b22',
          'editorWidget.border':                 '#30363d',
          'editorSuggestWidget.background':      '#161b22',
          'editorSuggestWidget.border':          '#30363d',
          'editorSuggestWidget.selectedBackground': '#21262d',
          'input.background':                    '#0d1117',
          'input.border':                        '#30363d',
          'input.foreground':                    '#e6edf3',
          'focusBorder':                         '#58a6ff',
          'scrollbarSlider.background':          '#30363d60',
          'scrollbarSlider.hoverBackground':     '#484f5890',
          'scrollbarSlider.activeBackground':    '#484f58',
          'minimap.background':                  '#0d1117',
          'minimap.selectionHighlight':          '#264f7880',
          'editorBracketMatch.background':       '#264f7840',
          'editorBracketMatch.border':           '#58a6ff',
          'editorOverviewRuler.border':          '#00000000',
          'panel.background':                    '#161b22',
          'panelTitle.activeBorder':             '#58a6ff',
        }
      });

      // ── Custom Light Theme ──
      monaco.editor.defineTheme('cf-light', {
        base: 'vs',
        inherit: true,
        rules: [
          { token: 'comment', foreground: '8c959f', fontStyle: 'italic' },
          { token: 'keyword', foreground: 'cf222e' },
          { token: 'string',  foreground: '0a3069' },
          { token: 'number',  foreground: '0550ae' },
          { token: 'type',    foreground: '953800' },
          { token: 'function',foreground: '8250df' },
        ],
        colors: {
          'editor.background':                '#ffffff',
          'editor.foreground':                '#1f2328',
          'editorLineNumber.foreground':      '#8c959f',
          'editorLineNumber.activeForeground':'#57606a',
          'editor.selectionBackground':       '#b6d9f7',
          'editor.lineHighlightBackground':   '#f6f8fa',
          'editor.lineHighlightBorder':       '#00000000',
          'editorCursor.foreground':          '#0969da',
          'editorWidget.background':          '#f6f8fa',
          'editorWidget.border':              '#d0d7de',
          'input.background':                 '#ffffff',
          'input.border':                     '#d0d7de',
          'focusBorder':                      '#0969da',
          'scrollbarSlider.background':       '#d0d7de60',
          'minimap.background':               '#f6f8fa',
          'editorBracketMatch.background':    '#b6d9f740',
          'editorBracketMatch.border':        '#0969da',
          'editorOverviewRuler.border':       '#00000000',
        }
      });

      // ── Create Editor ──
      App.editor = monaco.editor.create(
        document.getElementById('monacoEditor'),
        {
          theme:       App.theme === 'dark' ? 'cf-dark' : 'cf-light',
          fontSize:    App.fontSize,
          fontFamily:  "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace",
          fontLigatures: true,
          lineNumbers: 'on',
          roundedSelection: true,
          scrollBeyondLastLine: false,
          minimap:     { enabled: App.minimap && window.innerWidth > 900 },
          wordWrap:    App.wordWrap ? 'on' : 'off',
          tabSize:     2,
          insertSpaces: true,
          autoIndent:  'full',
          formatOnPaste: true,
          matchBrackets: 'always',
          bracketPairColorization: { enabled: true },
          folding:     true,
          foldingStrategy: 'indentation',
          renderLineHighlight: 'all',
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          padding:     { top: 14, bottom: 14 },
          overviewRulerBorder: false,
          hideCursorInOverviewRuler: true,
          scrollbar: {
            verticalScrollbarSize:   8,
            horizontalScrollbarSize: 8,
            useShadows: false,
          },
          suggestOnTriggerCharacters: true,
          quickSuggestions: { other: true, comments: false, strings: true },
          parameterHints: { enabled: true },
          contextmenu: true,
          multiCursorModifier: 'ctrlCmd',
          accessibilitySupport: 'auto',
          renderWhitespace: 'selection',
          guides: {
            indentation: true,
            bracketPairs: true,
          },
          stickyScroll: { enabled: true },
          linkedEditing: true,
        }
      );

      // Track cursor position
      App.editor.onDidChangeCursorPosition((e) => {
        const { lineNumber, column } = e.position;
        setStatus('statusPosition', `Ln ${lineNumber}, Col ${column}`);
      });

      // Track content changes (for unsaved indicator + auto-save)
      App.editor.onDidChangeModelContent(() => {
        if (!App.activeTab) return;
        App.unsaved.add(App.activeTab);
        updateUnsavedUI();
        const statusSave = document.getElementById('statusSave');
        statusSave.textContent = '● Unsaved';
        statusSave.classList.add('unsaved');
        // Debounced auto-save (2.5 seconds after last keystroke)
        clearTimeout(App._autoSaveTimer);
        App._autoSaveTimer = setTimeout(() => autoSave(), 2500);
      });

      resolve();
    });
  });
}

// ─────────────────────────────────────────
//  FILE MANAGEMENT
// ─────────────────────────────────────────
function createFile(name, content) {
  name = name.trim();
  if (!name) return null;
  if (App.files.find(f => f.name === name)) {
    showToast(`"${name}" already exists`, 'error');
    return null;
  }

  const file = {
    id:       genId(),
    name,
    content:  content !== undefined ? content : getTemplate(name),
    language: getLang(name),
    created:  Date.now(),
    modified: Date.now(),
  };

  App.files.push(file);
  dbPut('files', file);
  renderFileList();
  openInTab(file.id);
  showToast(`Created ${name}`, 'success');
  return file;
}

function deleteFile(id) {
  const file = App.files.find(f => f.id === id);
  if (!file) return;

  // Close tab if open
  const tabIdx = App.tabs.indexOf(id);
  if (tabIdx !== -1) {
    App.tabs.splice(tabIdx, 1);
    if (App.activeTab === id) {
      const next = App.tabs[Math.min(tabIdx, App.tabs.length - 1)] ?? null;
      App.activeTab = next;
    }
  }

  App.files = App.files.filter(f => f.id !== id);
  App.unsaved.delete(id);

  // Dispose Monaco model
  if (App.editorModels[id]) {
    App.editorModels[id].dispose();
    delete App.editorModels[id];
  }

  dbDelete('files', id);
  renderFileList();
  renderTabs();

  if (App.activeTab) {
    activateTab(App.activeTab);
  } else {
    showWelcome();
  }

  persistSession();
  showToast(`Deleted ${file.name}`, 'info');
}

function renameFile(id, newName) {
  newName = newName.trim();
  if (!newName) return;
  if (App.files.find(f => f.name === newName && f.id !== id)) {
    showToast(`"${newName}" already exists`, 'error');
    return;
  }

  const file = App.files.find(f => f.id === id);
  if (!file) return;

  file.name     = newName;
  file.language = getLang(newName);
  file.modified = Date.now();

  // Update Monaco model language
  if (App.editorModels[id]) {
    monaco.editor.setModelLanguage(App.editorModels[id], file.language);
  }

  dbPut('files', file);
  renderFileList();
  renderTabs();

  if (App.activeTab === id) updateStatusBar(file);
  showToast(`Renamed to ${newName}`, 'success');
}

function saveCurrentFile(silent = false) {
  if (!App.activeTab || !App.editor) return;
  const file = App.files.find(f => f.id === App.activeTab);
  if (!file) return;

  // Get latest content from active model
  const model = App.editorModels[App.activeTab] || App.editor.getModel();
  if (model) file.content = model.getValue();
  file.modified = Date.now();

  App.unsaved.delete(App.activeTab);
  dbPut('files', file);
  updateUnsavedUI();

  const statusSave = document.getElementById('statusSave');
  statusSave.textContent = '● All Saved';
  statusSave.classList.remove('unsaved');

  if (!silent) showToast(`Saved ${file.name}`, 'success');
}

function autoSave() {
  if (!App.activeTab || !App.editor) return;
  const file = App.files.find(f => f.id === App.activeTab);
  if (!file) return;

  const model = App.editorModels[App.activeTab] || App.editor.getModel();
  if (model) file.content = model.getValue();
  file.modified = Date.now();

  dbPut('files', file);
  // Don't clear unsaved — let explicit save do that
}

function downloadFile(id) {
  const file = App.files.find(f => f.id === id);
  if (!file) return;

  // Use the live editor content if this is the active tab
  let content = file.content;
  if (App.editorModels[id]) {
    content = App.editorModels[id].getValue();
  }

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Downloaded ${file.name}`, 'success');
}

function uploadFiles(fileList) {
  if (!fileList || fileList.length === 0) return;
  let done = 0;
  const total = fileList.length;

  Array.from(fileList).forEach(f => {
    // Only read text files (skip large binaries > 10MB)
    if (f.size > 10 * 1024 * 1024) {
      showToast(`${f.name} is too large (max 10MB)`, 'error');
      done++;
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target.result;
      const existing = App.files.find(file => file.name === f.name);

      if (existing) {
        existing.content  = content;
        existing.modified = Date.now();
        if (App.editorModels[existing.id]) {
          App.editorModels[existing.id].setValue(content);
        }
        dbPut('files', existing);
        renderFileList();
        openInTab(existing.id);
      } else {
        const file = {
          id:       genId(),
          name:     f.name,
          content,
          language: getLang(f.name),
          created:  Date.now(),
          modified: Date.now(),
        };
        App.files.push(file);
        dbPut('files', file);
        renderFileList();
        openInTab(file.id);
      }

      done++;
      if (done === total) {
        showToast(
          total === 1 ? `Uploaded ${fileList[0].name}` : `Uploaded ${total} files`,
          'success'
        );
      }
    };

    reader.onerror = () => {
      showToast(`Failed to read ${f.name}`, 'error');
      done++;
    };

    reader.readAsText(f);
  });
}

// ─────────────────────────────────────────
//  TAB MANAGEMENT
// ─────────────────────────────────────────
function openInTab(id) {
  const file = App.files.find(f => f.id === id);
  if (!file) return;

  if (!App.tabs.includes(id)) {
    App.tabs.push(id);
    renderTabs();
  }

  activateTab(id);
}

function activateTab(id) {
  if (!id) { showWelcome(); return; }

  const file = App.files.find(f => f.id === id);
  if (!file) return;

  // Persist content of the previously active tab
  if (App.activeTab && App.activeTab !== id && App.editorModels[App.activeTab]) {
    const prevFile = App.files.find(f => f.id === App.activeTab);
    if (prevFile) {
      prevFile.content = App.editorModels[App.activeTab].getValue();
    }
  }

  App.activeTab = id;
  hideWelcome();

  // Get or create Monaco model for this file
  if (!App.editorModels[id]) {
    App.editorModels[id] = monaco.editor.createModel(file.content, file.language);
  }

  App.editor.setModel(App.editorModels[id]);

  // Restore cursor / scroll position
  if (file._viewState) {
    App.editor.restoreViewState(file._viewState);
  }

  App.editor.focus();
  renderTabs();
  renderFileList();
  updateStatusBar(file);
  persistSession();
}

function closeTab(id, e) {
  if (e) { e.stopPropagation(); e.preventDefault(); }

  // Save the content before closing
  const file = App.files.find(f => f.id === id);
  if (file) {
    if (App.editorModels[id]) {
      file.content  = App.editorModels[id].getValue();
      file.modified = Date.now();
      dbPut('files', file);
    }
    // Save view state
    if (App.activeTab === id && App.editor) {
      file._viewState = App.editor.saveViewState();
    }
  }

  const idx = App.tabs.indexOf(id);
  App.tabs.splice(idx, 1);
  App.unsaved.delete(id);

  if (App.activeTab === id) {
    const next = App.tabs[Math.min(idx, App.tabs.length - 1)] ?? null;
    App.activeTab = next;
    activateTab(next);
  }

  renderTabs();
  renderFileList();
  persistSession();
}

// ─────────────────────────────────────────
//  RENDER FUNCTIONS
// ─────────────────────────────────────────
function renderFileList() {
  const list     = document.getElementById('fileList');
  const empty    = document.getElementById('emptyState');
  const existing = list.querySelectorAll('.file-item');
  existing.forEach(el => el.remove());

  if (App.files.length === 0) {
    empty.style.display = 'flex';
    return;
  }

  empty.style.display = 'none';

  // Sort: active first, then alphabetical
  const sorted = [...App.files].sort((a, b) => a.name.localeCompare(b.name));

  sorted.forEach(file => {
    const div = document.createElement('div');
    div.className = [
      'file-item',
      App.activeTab === file.id ? 'active'  : '',
      App.unsaved.has(file.id) ? 'unsaved' : '',
    ].filter(Boolean).join(' ');
    div.dataset.id = file.id;

    div.innerHTML = `
      <span class="fi-icon">${getIcon(file.name)}</span>
      <span class="fi-name">${escHtml(file.name)}</span>
      <div class="fi-actions">
        <button class="icon-btn" data-action="download" title="Download">
          <svg viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>
        </button>
        <button class="icon-btn" data-action="rename" title="Rename">
          <svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
        </button>
        <button class="icon-btn" data-action="delete" title="Delete">
          <svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
        </button>
      </div>
    `;

    div.addEventListener('click', (e) => {
      if (!e.target.closest('[data-action]')) openInTab(file.id);
    });

    div.querySelector('[data-action="download"]').addEventListener('click', (e) => {
      e.stopPropagation(); downloadFile(file.id);
    });

    div.querySelector('[data-action="rename"]').addEventListener('click', (e) => {
      e.stopPropagation(); openRenameModal(file.id);
    });

    div.querySelector('[data-action="delete"]').addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm(`Delete "${file.name}"?\nThis cannot be undone.`)) {
        deleteFile(file.id);
      }
    });

    div.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, file.id);
    });

    list.appendChild(div);
  });
}

function renderTabs() {
  const container = document.getElementById('tabsContainer');
  container.innerHTML = '';

  App.tabs.forEach(id => {
    const file = App.files.find(f => f.id === id);
    if (!file) return;

    const tab = document.createElement('div');
    tab.className = [
      'tab',
      App.activeTab === id ? 'active'  : '',
      App.unsaved.has(id)  ? 'unsaved' : '',
    ].filter(Boolean).join(' ');
    tab.dataset.id  = id;
    tab.title       = file.name;
    tab.draggable   = true;

    tab.innerHTML = `
      <span class="tab-icon">${getIcon(file.name)}</span>
      <span class="tab-name">${escHtml(file.name)}</span>
      <button class="tab-close" aria-label="Close ${escHtml(file.name)}">
        <svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
      </button>
    `;

    tab.addEventListener('click', (e) => {
      if (!e.target.closest('.tab-close')) openInTab(id);
    });

    tab.querySelector('.tab-close').addEventListener('click', (e) => closeTab(id, e));

    // Middle-click to close
    tab.addEventListener('mousedown', (e) => {
      if (e.button === 1) { e.preventDefault(); closeTab(id); }
    });

    container.appendChild(tab);
  });

  // Scroll active tab into view
  const activeEl = container.querySelector('.tab.active');
  if (activeEl) activeEl.scrollIntoView({ inline: 'nearest', behavior: 'smooth' });
}

function updateStatusBar(file) {
  if (!file) return;
  setStatus('statusFileName', file.name);
  setStatus('statusLanguage', getLangLabel(file.name));
}

function setStatus(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function updateUnsavedUI() {
  document.querySelectorAll('.file-item').forEach(el => {
    el.classList.toggle('unsaved', App.unsaved.has(el.dataset.id));
  });
  document.querySelectorAll('.tab').forEach(el => {
    el.classList.toggle('unsaved', App.unsaved.has(el.dataset.id));
  });
}

function showWelcome() {
  document.getElementById('welcomeScreen').style.display  = 'flex';
  document.getElementById('monacoEditor').style.display   = 'none';
  setStatus('statusFileName', 'No file open');
  setStatus('statusLanguage', 'Plain Text');
  setStatus('statusPosition', 'Ln 1, Col 1');
}

function hideWelcome() {
  document.getElementById('welcomeScreen').style.display = 'none';
  document.getElementById('monacoEditor').style.display  = 'block';
}

// ─────────────────────────────────────────
//  THEME
// ─────────────────────────────────────────
function applyTheme(theme) {
  App.theme = theme;
  document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');

  const sunIcon  = document.querySelector('.sun-icon');
  const moonIcon = document.querySelector('.moon-icon');
  if (sunIcon && moonIcon) {
    sunIcon.style.display  = theme === 'light' ? 'none' : 'block';
    moonIcon.style.display = theme === 'light' ? 'block' : 'none';
  }

  if (App.editor) {
    monaco.editor.setTheme(theme === 'dark' ? 'cf-dark' : 'cf-light');
  }

  dbPut('settings', { key: 'theme', value: theme });
}

function toggleTheme() {
  applyTheme(App.theme === 'dark' ? 'light' : 'dark');
  showToast(`Switched to ${App.theme} theme`, 'info');
}

// ─────────────────────────────────────────
//  SIDEBAR
// ─────────────────────────────────────────
function setSidebar(open) {
  App.sidebarOpen = open;
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const isMobile = window.innerWidth <= 768;

  if (isMobile) {
    sidebar.classList.toggle('mobile-open', open);
    overlay.classList.toggle('visible', open);
    sidebar.classList.remove('collapsed');
  } else {
    sidebar.classList.toggle('collapsed', !open);
    overlay.classList.remove('visible');
  }

  setTimeout(() => App.editor && App.editor.layout(), 280);
}

function toggleSidebar() {
  setSidebar(!App.sidebarOpen);
}

// ─────────────────────────────────────────
//  FONT SIZE
// ─────────────────────────────────────────
function setFontSize(delta) {
  App.fontSize = Math.max(10, Math.min(28, App.fontSize + delta));
  if (App.editor) App.editor.updateOptions({ fontSize: App.fontSize });
  dbPut('settings', { key: 'fontSize', value: App.fontSize });
  showToast(`Font size: ${App.fontSize}px`, 'info');
}

function resetFontSize() {
  App.fontSize = 14;
  if (App.editor) App.editor.updateOptions({ fontSize: 14 });
  dbPut('settings', { key: 'fontSize', value: 14 });
  showToast('Font size reset to 14px', 'info');
}

// ─────────────────────────────────────────
//  EDITOR OPTIONS TOGGLES
// ─────────────────────────────────────────
function toggleMinimap() {
  App.minimap = !App.minimap;
  if (App.editor) App.editor.updateOptions({ minimap: { enabled: App.minimap && window.innerWidth > 900 } });
  dbPut('settings', { key: 'minimap', value: App.minimap });
  showToast(`Minimap ${App.minimap ? 'on' : 'off'}`, 'info');
}

function toggleWordWrap() {
  App.wordWrap = !App.wordWrap;
  if (App.editor) App.editor.updateOptions({ wordWrap: App.wordWrap ? 'on' : 'off' });
  dbPut('settings', { key: 'wordWrap', value: App.wordWrap });
  showToast(`Word wrap ${App.wordWrap ? 'on' : 'off'}`, 'info');
}

// ─────────────────────────────────────────
//  CONTEXT MENU
// ─────────────────────────────────────────
function showContextMenu(x, y, fileId) {
  App.contextTarget = fileId;
  const menu = document.getElementById('contextMenu');
  menu.classList.add('visible');

  const mw = 170, mh = 120;
  const vw = window.innerWidth, vh = window.innerHeight;
  menu.style.left = Math.min(x, vw - mw - 8) + 'px';
  menu.style.top  = Math.min(y, vh - mh - 8) + 'px';
}

function hideContextMenu() {
  document.getElementById('contextMenu').classList.remove('visible');
  App.contextTarget = null;
}

// ─────────────────────────────────────────
//  MODALS
// ─────────────────────────────────────────
function openModal(id) {
  document.getElementById(id).classList.add('visible');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('visible');
}

function openNewFileModal() {
  closeMenus();
  openModal('newFileModal');
  const inp = document.getElementById('newFileNameInput');
  inp.value = '';
  inp.focus();
}

function openRenameModal(fileId) {
  const file = App.files.find(f => f.id === fileId);
  if (!file) return;
  App._renameTarget = fileId;
  openModal('renameModal');
  const inp = document.getElementById('renameInput');
  inp.value = file.name;
  setTimeout(() => {
    inp.focus();
    const dotIdx = file.name.lastIndexOf('.');
    inp.setSelectionRange(0, dotIdx > 0 ? dotIdx : file.name.length);
  }, 50);
}

// ─────────────────────────────────────────
//  TOAST NOTIFICATIONS
// ─────────────────────────────────────────
function showToast(msg, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className   = `toast ${type} show`;
  clearTimeout(App._toastTimer);
  App._toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

// ─────────────────────────────────────────
//  MENU DROPDOWNS
// ─────────────────────────────────────────
function closeMenus() {
  document.querySelectorAll('.menu-item.open').forEach(el => el.classList.remove('open'));
}

function initMenus() {
  document.querySelectorAll('.menu-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = item.classList.contains('open');
      closeMenus();
      if (!isOpen) item.classList.add('open');
    });
  });

  document.addEventListener('click', closeMenus);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeMenus();
      hideContextMenu();
      closeModal('newFileModal');
      closeModal('renameModal');
    }
  });
}

// ─────────────────────────────────────────
//  RESIZE HANDLE
// ─────────────────────────────────────────
function initResizeHandle() {
  const handle  = document.getElementById('resizeHandle');
  const sidebar = document.getElementById('sidebar');
  let dragging = false, startX = 0, startW = 0;

  handle.addEventListener('mousedown', (e) => {
    if (window.innerWidth <= 768) return;
    dragging = true;
    startX   = e.clientX;
    startW   = sidebar.offsetWidth;
    handle.classList.add('active');
    document.body.style.cursor    = 'col-resize';
    document.body.style.userSelect = 'none';
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const newW = Math.max(140, Math.min(500, startW + e.clientX - startX));
    sidebar.style.width = newW + 'px';
    document.documentElement.style.setProperty('--sidebar-w', newW + 'px');
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove('active');
    document.body.style.cursor     = '';
    document.body.style.userSelect = '';
    App.editor && App.editor.layout();
  });
}

// ─────────────────────────────────────────
//  KEYBOARD SHORTCUTS
// ─────────────────────────────────────────
function initKeyboard() {
  document.addEventListener('keydown', (e) => {
    const ctrl = e.ctrlKey || e.metaKey;

    if (ctrl && e.key === 's')          { e.preventDefault(); saveCurrentFile(); }
    else if (ctrl && e.key === 'n')     { e.preventDefault(); openNewFileModal(); }
    else if (ctrl && e.key === 'b')     { e.preventDefault(); toggleSidebar(); }
    else if (ctrl && e.key === 'd')     { e.preventDefault(); if (App.activeTab) downloadFile(App.activeTab); }
    else if (ctrl && e.key === 'w')     { e.preventDefault(); if (App.activeTab) closeTab(App.activeTab); }
    else if (ctrl && e.key === '=')     { e.preventDefault(); setFontSize(+1); }
    else if (ctrl && e.key === '-')     { e.preventDefault(); setFontSize(-1); }
    else if (ctrl && e.key === '0')     { e.preventDefault(); resetFontSize(); }
    else if (ctrl && e.shiftKey && e.key === 'P') { e.preventDefault(); if (App.editor) App.editor.getAction('editor.action.quickCommand')?.run(); }
    else if (ctrl && e.key === 'Tab') {
      e.preventDefault();
      if (App.tabs.length > 1) {
        const idx  = App.tabs.indexOf(App.activeTab);
        const next = App.tabs[(idx + 1) % App.tabs.length];
        openInTab(next);
      }
    }
    else if (ctrl && e.shiftKey && e.key === 'Tab') {
      e.preventDefault();
      if (App.tabs.length > 1) {
        const idx  = App.tabs.indexOf(App.activeTab);
        const prev = App.tabs[(idx - 1 + App.tabs.length) % App.tabs.length];
        openInTab(prev);
      }
    }
    else if (e.altKey && e.key === 'z') {
      e.preventDefault();
      toggleWordWrap();
    }
  });
}

// ─────────────────────────────────────────
//  EVENT LISTENERS
// ─────────────────────────────────────────
function initEvents() {
  // ── Hamburger ──
  document.getElementById('hamburgerBtn').addEventListener('click', toggleSidebar);

  // ── Sidebar Actions ──
  document.getElementById('newFileSidebarBtn').addEventListener('click', openNewFileModal);
  document.getElementById('uploadSidebarBtn').addEventListener('click', () => document.getElementById('fileInput').click());
  document.getElementById('createFirstBtn')?.addEventListener('click', openNewFileModal);

  // ── Tabs ──
  document.getElementById('newTabBtn').addEventListener('click', openNewFileModal);

  // ── Welcome Screen ──
  document.getElementById('welcomeNewBtn').addEventListener('click', openNewFileModal);
  document.getElementById('welcomeUploadBtn').addEventListener('click', () => document.getElementById('fileInput').click());

  // ── File Input ──
  document.getElementById('fileInput').addEventListener('change', (e) => {
    if (e.target.files.length) {
      uploadFiles(e.target.files);
      e.target.value = '';
    }
  });

  // ── Theme Toggle Button ──
  document.getElementById('themeToggleBtn').addEventListener('click', toggleTheme);

  // ── File Menu ──
  document.getElementById('newFileBtn').addEventListener('click',      () => { closeMenus(); openNewFileModal(); });
  document.getElementById('uploadFileBtn').addEventListener('click',   () => { closeMenus(); document.getElementById('fileInput').click(); });
  document.getElementById('saveFileBtn').addEventListener('click',     () => { closeMenus(); saveCurrentFile(); });
  document.getElementById('downloadFileBtn').addEventListener('click', () => { closeMenus(); if (App.activeTab) downloadFile(App.activeTab); });
  document.getElementById('closeTabBtn').addEventListener('click',     () => { closeMenus(); if (App.activeTab) closeTab(App.activeTab); });

  // ── Edit Menu ──
  document.getElementById('findBtn').addEventListener('click', () => {
    closeMenus();
    if (App.editor && App.activeTab) App.editor.getAction('actions.find')?.run();
  });
  document.getElementById('findReplaceBtn').addEventListener('click', () => {
    closeMenus();
    if (App.editor && App.activeTab) App.editor.getAction('editor.action.startFindReplaceAction')?.run();
  });
  document.getElementById('undoBtn').addEventListener('click', () => {
    closeMenus();
    App.editor?.trigger('menu', 'undo', null);
  });
  document.getElementById('redoBtn').addEventListener('click', () => {
    closeMenus();
    App.editor?.trigger('menu', 'redo', null);
  });
  document.getElementById('selectAllBtn').addEventListener('click', () => {
    closeMenus();
    App.editor?.trigger('menu', 'selectAll', null);
  });

  // ── View Menu ──
  document.getElementById('toggleSidebarBtn').addEventListener('click',  () => { closeMenus(); toggleSidebar(); });
  document.getElementById('toggleMinimapBtn').addEventListener('click',  () => { closeMenus(); toggleMinimap(); });
  document.getElementById('toggleWordWrapBtn').addEventListener('click', () => { closeMenus(); toggleWordWrap(); });
  document.getElementById('zoomInBtn').addEventListener('click',         () => { closeMenus(); setFontSize(+1); });
  document.getElementById('zoomOutBtn').addEventListener('click',        () => { closeMenus(); setFontSize(-1); });
  document.getElementById('zoomResetBtn').addEventListener('click',      () => { closeMenus(); resetFontSize(); });
  document.getElementById('toggleThemeMenuBtn').addEventListener('click',() => { closeMenus(); toggleTheme(); });

  // ── New File Modal ──
  document.getElementById('closeNewFileModal').addEventListener('click', () => closeModal('newFileModal'));
  document.getElementById('cancelNewFile').addEventListener('click',     () => closeModal('newFileModal'));
  document.getElementById('confirmNewFile').addEventListener('click', () => {
    const name = document.getElementById('newFileNameInput').value.trim();
    if (name) { createFile(name); closeModal('newFileModal'); }
    else document.getElementById('newFileNameInput').focus();
  });
  document.getElementById('newFileNameInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('confirmNewFile').click();
  });
  document.getElementById('newFileModal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal('newFileModal');
  });

  // ── Preset Buttons ──
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = document.getElementById('newFileNameInput');
      const ext = btn.dataset.ext;
      const cur = inp.value.trim();
      if (!cur) {
        inp.value = 'untitled' + ext;
      } else if (!cur.includes('.')) {
        inp.value = cur + ext;
      } else {
        // Replace existing extension
        inp.value = cur.replace(/\.[^.]+$/, '') + ext;
      }
      inp.focus();
    });
  });

  // ── Rename Modal ──
  document.getElementById('closeRenameModal').addEventListener('click', () => closeModal('renameModal'));
  document.getElementById('cancelRename').addEventListener('click',     () => closeModal('renameModal'));
  document.getElementById('confirmRename').addEventListener('click', () => {
    const name = document.getElementById('renameInput').value.trim();
    if (name && App._renameTarget) {
      renameFile(App._renameTarget, name);
      closeModal('renameModal');
    }
  });
  document.getElementById('renameInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('confirmRename').click();
  });
  document.getElementById('renameModal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal('renameModal');
  });

  // ── Context Menu ──
  document.getElementById('ctxOpen').addEventListener('click', () => {
    const id = App.contextTarget; hideContextMenu();
    if (id) openInTab(id);
  });
  document.getElementById('ctxRename').addEventListener('click', () => {
    const id = App.contextTarget; hideContextMenu();
    if (id) openRenameModal(id);
  });
  document.getElementById('ctxDownload').addEventListener('click', () => {
    const id = App.contextTarget; hideContextMenu();
    if (id) downloadFile(id);
  });
  document.getElementById('ctxDelete').addEventListener('click', () => {
    const id = App.contextTarget; hideContextMenu();
    if (id) {
      const file = App.files.find(f => f.id === id);
      if (file && confirm(`Delete "${file.name}"?\nThis cannot be undone.`)) deleteFile(id);
    }
  });
  document.addEventListener('click', hideContextMenu);

  // ── Sidebar Mobile Overlay ──
  document.getElementById('sidebarOverlay').addEventListener('click', () => {
    setSidebar(false);
  });

  // ── Window Resize ──
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      App.editor?.layout();
      if (App.editor && App.minimap) {
        App.editor.updateOptions({ minimap: { enabled: App.minimap && window.innerWidth > 900 } });
      }
    }, 100);
  });

  // ── Drag & Drop onto editor panel ──
  const editorPanel = document.getElementById('editorPanel');
  editorPanel.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  editorPanel.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
  });

  // Drag & drop anywhere on body
  document.body.addEventListener('dragover', (e) => e.preventDefault());
  document.body.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
  });
}

// ─────────────────────────────────────────
//  SERVICE WORKER
// ─────────────────────────────────────────
function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js')
      .then(reg => {
        console.log('[CodeFlow] SW registered, scope:', reg.scope);
        // Listen for updates
        reg.onupdatefound = () => {
          const worker = reg.installing;
          worker.onstatechange = () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              showToast('Update available — refresh to apply', 'info');
            }
          };
        };
      })
      .catch(err => console.warn('[CodeFlow] SW registration failed:', err));
  }
}

// ─────────────────────────────────────────
//  LOADING SCREEN
// ─────────────────────────────────────────
function createLoadingScreen() {
  const el = document.createElement('div');
  el.id = 'loadingScreen';
  el.innerHTML = `
    <svg class="loading-logo" viewBox="0 0 24 24">
      <path d="M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z"/>
    </svg>
    <span class="loading-text">Loading CodeFlow...</span>
    <div class="loading-bar-track"><div class="loading-bar"></div></div>
  `;
  document.body.appendChild(el);
  return el;
}

function hideLoadingScreen(el) {
  el.classList.add('fade-out');
  setTimeout(() => el.remove(), 450);
}

// ─────────────────────────────────────────
//  MAIN INIT
// ─────────────────────────────────────────
async function init() {
  const loading = createLoadingScreen();

  try {
    // 1. Init IndexedDB
    App.db = await initDB();

    // 2. Load saved files and settings
    const [files, settings] = await Promise.all([
      dbGetAll('files'),
      dbGetAll('settings'),
    ]);

    App.files = files || [];

    const sm = {};
    (settings || []).forEach(s => (sm[s.key] = s.value));
    App.theme    = sm.theme    ?? 'dark';
    App.fontSize = sm.fontSize ?? 14;
    App.minimap  = sm.minimap  ?? false;
    App.wordWrap = sm.wordWrap ?? false;

    // 3. Apply saved theme (before Monaco)
    applyTheme(App.theme);

    // 4. Init Monaco Editor
    await initMonaco();

    // 5. Restore session
    const savedTabs   = (sm.tabs      || []).filter(id => App.files.find(f => f.id === id));
    const savedActive = sm.activeTab  || null;

    App.tabs = savedTabs;
    renderFileList();
    renderTabs();

    if (savedActive && App.files.find(f => f.id === savedActive) && App.tabs.includes(savedActive)) {
      activateTab(savedActive);
    } else if (App.tabs.length > 0) {
      activateTab(App.tabs[0]);
    } else {
      showWelcome();
    }

    // 6. Wire up all interactions
    initMenus();
    initEvents();
    initKeyboard();
    initResizeHandle();

    // 7. Register PWA service worker
    registerSW();

    // 8. Done — hide loading screen
    hideLoadingScreen(loading);

    console.log('[CodeFlow] Ready ✓', App.files.length, 'files loaded');

  } catch (err) {
    console.error('[CodeFlow] Initialization failed:', err);
    loading.innerHTML = `
      <span style="color:var(--danger);font-size:14px;text-align:center;padding:20px">
        ⚠ Failed to initialize editor.<br><br>
        <button onclick="location.reload()" style="color:var(--accent);text-decoration:underline;cursor:pointer;background:none;border:none;font-size:14px">
          Click to reload
        </button>
      </span>
    `;
  }
}

// ─────────────────────────────────────────
//  BOOT
// ─────────────────────────────────────────
window.addEventListener('DOMContentLoaded', init);

// Warn before unloading if unsaved changes exist
window.addEventListener('beforeunload', (e) => {
  if (App.unsaved.size > 0) {
    e.preventDefault();
    e.returnValue = '';
  }
});
