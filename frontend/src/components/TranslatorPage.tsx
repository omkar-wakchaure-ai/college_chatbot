import { ArrowRight, Check, Copy, Languages, LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { translateEnglishToMarathi } from "../services/translator";

const maxCharacters = 10_000;

export function TranslatorPage() {
  const [sourceText, setSourceText] = useState("");
  const [translation, setTranslation] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = sourceText.trim();
    if (!text || isLoading) return;

    setError("");
    setTranslation("");
    setCopied(false);
    setIsLoading(true);
    try {
      const result = await translateEnglishToMarathi(text);
      setTranslation(result);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to translate this text. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function copyTranslation() {
    try {
      await navigator.clipboard.writeText(translation);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Copying isn’t available in this browser. You can select and copy the translation.");
    }
  }

  function clearText() {
    setSourceText("");
    setTranslation("");
    setError("");
    setCopied(false);
  }

  return (
    <section className="translator-page">
      <div className="translator-heading">
        <div className="translator-heading-icon"><Languages size={22} /></div>
        <p className="eyebrow">Translation tool</p>
        <h1>English to Marathi</h1>
        <p className="translator-subtitle">Translate naturally, while keeping the meaning and tone of your words.</p>
      </div>

      <form className="translator-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="translation-panels">
          <label className="translation-panel">
            <span className="translation-panel-header">
              <span className="language-label"><span className="language-dot language-dot-en" />English</span>
              <span className="language-code">EN</span>
            </span>
            <textarea
              className="translation-input"
              placeholder="Type or paste your English text here…"
              value={sourceText}
              maxLength={maxCharacters}
              onChange={(event) => setSourceText(event.target.value)}
              aria-label="English text to translate"
            />
            <span className="character-count">{sourceText.length.toLocaleString()} / {maxCharacters.toLocaleString()}</span>
          </label>

          <div className="translation-direction rotate-90 md:rotate-0" aria-hidden="true">
            <ArrowRight size={17} />
          </div>

          <div className="translation-panel translation-output-panel">
            <div className="translation-panel-header">
              <span className="language-label"><span className="language-dot language-dot-mr" />Marathi</span>
              <span className="language-code">मराठी</span>
            </div>
            <div className={`translation-output ${translation ? "has-translation" : ""}`} aria-live="polite">
              {isLoading ? (
                <div className="translation-loading" role="status">
                  <LoaderCircle className="animate-spin" size={18} />
                  <span>Translating your text…</span>
                </div>
              ) : translation ? (
                <p>{translation}</p>
              ) : (
                <p className="translation-placeholder">Your Marathi translation will appear here.</p>
              )}
            </div>
            {translation && (
              <button
                className="translation-copy-button"
                type="button"
                onClick={() => void copyTranslation()}
                aria-label={copied ? "Translation copied" : "Copy translation"}
                title={copied ? "Copied" : "Copy translation"}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            )}
          </div>
        </div>

        {error && <p className="translator-error" role="alert">{error}</p>}

        <div className="translator-actions">
          <button
            className="translate-button"
            type="submit"
            disabled={isLoading || !sourceText.trim()}
          >
            {isLoading ? <LoaderCircle className="animate-spin" size={17} /> : <Sparkles size={17} />}
            {isLoading ? "Translating…" : "Translate to Marathi"}
          </button>
          <button
            className="clear-button"
            type="button"
            onClick={clearText}
            disabled={isLoading || (!sourceText && !translation && !error)}
          >
            <RotateCcw size={15} />
            Clear
          </button>
        </div>
      </form>

      <p className="translator-note">Translations are AI-generated. Review important or formal text before using it.</p>
    </section>
  );
}
