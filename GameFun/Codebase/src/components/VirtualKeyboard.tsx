import { useState, useEffect, useRef, useCallback } from "react";
import { ControllerPrompt, type ControllerPromptStyle } from "../controller/ControllerPrompt";

type Props = {
  title?: string;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  onSubmit?: (val?: string) => void;
  promptStyle?: ControllerPromptStyle;
  placeholder?: string;
};

const KEYBOARD_ROWS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["Z", "X", "C", "V", "B", "N", "M", ".", "-", "_"],
];

export function VirtualKeyboard({
  title = "Virtual Keyboard",
  value,
  onChange,
  onClose,
  onSubmit,
  promptStyle = "playstation",
  placeholder = "Type text...",
}: Props) {
  const [text, setText] = useState(value || "");
  const [cursorPos, setCursorPos] = useState((value || "").length);

  const textRef = useRef(text);
  textRef.current = text;

  const cursorPosRef = useRef(cursorPos);
  cursorPosRef.current = cursorPos;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const handleKeyPress = useCallback((char: string) => {
    const current = textRef.current;
    const pos = cursorPosRef.current;
    const next = current.slice(0, pos) + char + current.slice(pos);
    setText(next);
    setCursorPos(pos + char.length);
    onChangeRef.current(next);
  }, []);

  const handleBackspace = useCallback(() => {
    const current = textRef.current;
    const pos = cursorPosRef.current;
    if (pos > 0) {
      const next = current.slice(0, pos - 1) + current.slice(pos);
      setText(next);
      setCursorPos(pos - 1);
      onChangeRef.current(next);
    }
  }, []);

  const handleCursorLeft = useCallback(() => {
    setCursorPos((prev) => Math.max(0, prev - 1));
  }, []);

  const handleCursorRight = useCallback(() => {
    setCursorPos((prev) => Math.min(textRef.current.length, prev + 1));
  }, []);

  const handleClear = useCallback(() => {
    setText("");
    setCursorPos(0);
    onChangeRef.current("");
  }, []);

  const handleDone = useCallback(() => {
    const finalVal = textRef.current;
    onCloseRef.current();
    onChangeRef.current(finalVal);
    if (onSubmitRef.current) {
      const submitFn = onSubmitRef.current;
      window.setTimeout(() => {
        submitFn(finalVal);
      }, 0);
    }
  }, []);

  useEffect(() => {
    const onBackspace = () => handleBackspace();
    const onClear = () => handleClear();
    const onSubmitEv = () => handleDone();
    const onSpace = () => handleKeyPress(" ");
    const onCursorL = () => handleCursorLeft();
    const onCursorR = () => handleCursorRight();

    window.addEventListener("gamefun-vk-backspace", onBackspace);
    window.addEventListener("gamefun-vk-clear", onClear);
    window.addEventListener("gamefun-vk-submit", onSubmitEv);
    window.addEventListener("gamefun-vk-space", onSpace);
    window.addEventListener("gamefun-vk-cursor-left", onCursorL);
    window.addEventListener("gamefun-vk-cursor-right", onCursorR);

    // Physical Keyboard Direct Typing Sync
    const handlePhysicalKeyDown = (e: KeyboardEvent) => {
      if (!e.isTrusted) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        handleDone();
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        e.stopPropagation();
        handleBackspace();
        return;
      }

      if (e.key === "Delete") {
        e.preventDefault();
        e.stopPropagation();
        const current = textRef.current;
        const pos = cursorPosRef.current;
        if (pos < current.length) {
          const next = current.slice(0, pos) + current.slice(pos + 1);
          setText(next);
          onChangeRef.current(next);
        }
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        handleCursorLeft();
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        handleCursorRight();
        return;
      }

      if (e.key === "Home") {
        e.preventDefault();
        e.stopPropagation();
        setCursorPos(0);
        return;
      }

      if (e.key === "End") {
        e.preventDefault();
        e.stopPropagation();
        setCursorPos(textRef.current.length);
        return;
      }

      // Printable single characters (letters, numbers, symbols, space)
      if (e.key.length === 1) {
        e.preventDefault();
        e.stopPropagation();
        handleKeyPress(e.key);
      }
    };

    window.addEventListener("keydown", handlePhysicalKeyDown, { capture: true });

    return () => {
      window.removeEventListener("gamefun-vk-backspace", onBackspace);
      window.removeEventListener("gamefun-vk-clear", onClear);
      window.removeEventListener("gamefun-vk-submit", onSubmitEv);
      window.removeEventListener("gamefun-vk-space", onSpace);
      window.removeEventListener("gamefun-vk-cursor-left", onCursorL);
      window.removeEventListener("gamefun-vk-cursor-right", onCursorR);
      window.removeEventListener("keydown", handlePhysicalKeyDown, { capture: true });
    };
  }, [handleBackspace, handleClear, handleCursorLeft, handleCursorRight, handleDone, handleKeyPress]);

  useEffect(() => {
    const active = document.activeElement;
    if (!active || !active.closest("#virtual-keyboard")) {
      const firstKey = document.querySelector<HTMLElement>("#virtual-keyboard .vk-key");
      firstKey?.focus();
    }
  }, []);

  return (
    <div id="virtual-keyboard" className="show" onClick={(e) => e.stopPropagation()}>
      <div className="vk-backdrop" onClick={onClose} />
      <div className="vk-panel">
        <div className="vk-header">
          <div className="vk-title">{title}</div>
          <button type="button" className="vk-close-btn" tabIndex={0} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="vk-input-preview">
          {text ? (
            <span className="vk-text-render">
              {text.slice(0, cursorPos)}
              <span className="vk-caret" />
              {text.slice(cursorPos)}
            </span>
          ) : (
            <>
              <span className="vk-caret" />
              <span className="vk-placeholder">{placeholder}</span>
            </>
          )}
        </div>

        <div className="vk-grid">
          {KEYBOARD_ROWS.map((row, rowIndex) => (
            <div key={rowIndex} className="vk-row">
              {row.map((char) => (
                <button
                  key={char}
                  type="button"
                  className="vk-key"
                  tabIndex={0}
                  onClick={() => handleKeyPress(char)}
                >
                  {char}
                </button>
              ))}
            </div>
          ))}

          <div className="vk-row vk-action-row">
            <button
              type="button"
              className="vk-key vk-key-nav"
              tabIndex={0}
              onClick={handleCursorLeft}
              title="Move Cursor Left (LB / ◀)"
            >
              ◀
            </button>

            <button
              type="button"
              className="vk-key vk-key-nav"
              tabIndex={0}
              onClick={handleCursorRight}
              title="Move Cursor Right (RB / ▶)"
            >
              ▶
            </button>

            <button
              type="button"
              className="vk-key vk-key-space"
              tabIndex={0}
              onClick={() => handleKeyPress(" ")}
            >
              SPACE
            </button>

            <button
              type="button"
              className="vk-key vk-key-action"
              tabIndex={0}
              onClick={handleBackspace}
            >
              <ControllerPrompt action="OPTIONS" style={promptStyle} /> BACKSPACE
            </button>

            <button
              type="button"
              className="vk-key vk-key-action"
              tabIndex={0}
              onClick={handleClear}
            >
              <ControllerPrompt action="FILTER" style={promptStyle} /> CLEAR
            </button>

            <button
              type="button"
              className="vk-key vk-key-primary"
              tabIndex={0}
              onClick={handleDone}
            >
              <ControllerPrompt action="MENU" style={promptStyle} /> DONE
            </button>
          </div>
        </div>

        <div className="vk-footer-prompts">
          <span><ControllerPrompt action="SELECT" style={promptStyle} /> Select Key</span>
          <span><ControllerPrompt action="TAB_PREVIOUS" style={promptStyle} /> Cursor Left</span>
          <span><ControllerPrompt action="TAB_NEXT" style={promptStyle} /> Cursor Right</span>
          <span><ControllerPrompt action="OPTIONS" style={promptStyle} /> Backspace</span>
          <span><ControllerPrompt action="MENU" style={promptStyle} /> Done</span>
          <span><ControllerPrompt action="BACK" style={promptStyle} /> Close</span>
        </div>
      </div>
    </div>
  );
}
