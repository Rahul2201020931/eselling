import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';

// Search box with suggestions (categories and matching ad titles) while typing.
export default function SearchBox({ initial, onSearch, onPickCategory }) {
  const { t, label } = useI18n();
  const [text, setText] = useState(initial);
  const [open, setOpen] = useState(false);
  const [suggest, setSuggest] = useState({ categories: [], titles: [] });
  const [active, setActive] = useState(-1);
  const boxRef = useRef(null);

  useEffect(() => setText(initial), [initial]);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) {
      setSuggest({ categories: [], titles: [] });
      return undefined;
    }
    const timer = setTimeout(() => {
      api
        .get(`/listings/suggest?q=${encodeURIComponent(q)}`)
        .then((d) => {
          setSuggest(d);
          setActive(-1);
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    const close = (e) => !boxRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  const options = [
    ...suggest.categories.map((c) => ({ kind: 'category', ...c })),
    ...suggest.titles.map((title) => ({ kind: 'title', title })),
  ];

  const choose = (o) => {
    setOpen(false);
    if (o.kind === 'category') {
      setText('');
      onPickCategory(o.category, o.subcategory);
    } else {
      setText(o.title);
      onSearch(o.title);
    }
  };

  const onKeyDown = (e) => {
    if (!open || !options.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <form
      className="searchbar"
      ref={boxRef}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        setOpen(false);
        onSearch(text.trim());
      }}
    >
      <div className="search-input">
        <span className="search-icon" aria-hidden="true">
          🔍
        </span>
        <input
          type="search"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t('Search mobiles, bikes, rooms...')}
          aria-label={t('Search')}
          autoComplete="off"
          enterKeyHint="search"
        />
        {open && options.length > 0 && (
          <ul className="suggest" role="listbox">
            {options.map((o, i) => (
              <li key={`${o.kind}-${o.category}-${o.subcategory}-${o.title}`} role="option" aria-selected={i === active}>
                <button type="button" className={i === active ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)}>
                  {o.kind === 'category' ? (
                    <>
                      <span className="suggest-tag">{t('Category')}</span>
                      {label(o.category)}
                      {o.subcategory ? ` › ${label(o.subcategory)}` : ''}
                    </>
                  ) : (
                    <>🔍 {o.title}</>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="submit">{t('Search')}</button>
    </form>
  );
}
