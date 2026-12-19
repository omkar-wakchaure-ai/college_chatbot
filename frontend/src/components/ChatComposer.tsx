import { ArrowUp, Square } from "lucide-react";
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";

interface ChatComposerProps {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onSend: () => void;
}

export function ChatComposer({ value, disabled, onChange, onSend }: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
  }, [value]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSend();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSend();
    }
  }

  const canSend = value.trim().length > 0 && !disabled;

  return (
    <form className="composer-shell" onSubmit={submit}>
      <label className="sr-only" htmlFor="chat-input">Message Omkar AI</label>
      <textarea
        ref={textareaRef}
        id="chat-input"
        className="composer-textarea"
        rows={1}
        maxLength={12_000}
        placeholder="Message Omkar AI"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <div className="flex items-center justify-between gap-3 px-1 pb-1">
        <p className="pl-2 text-[11px] text-slate-400">Shift + Enter for a new line</p>
        <button
          className="send-button"
          type="submit"
          disabled={!canSend}
          aria-label={disabled ? "Generating response" : "Send message"}
          title={disabled ? "Generating response" : "Send message"}
        >
          {disabled ? <Square size={14} fill="currentColor" /> : <ArrowUp size={19} strokeWidth={2.5} />}
        </button>
      </div>
    </form>
  );
}
