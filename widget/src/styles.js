// Widget styles as a string, injected into the Shadow DOM so the host page's
// CSS can't leak in and ours can't leak out. `--accent` is set at runtime.
export const styles = `
:host { all: initial; }
* { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }

.launcher {
  position: fixed; bottom: 20px; right: 20px; z-index: 2147483000;
  width: 56px; height: 56px; border-radius: 50%; border: none; cursor: pointer;
  background: var(--accent); color: #fff; font-size: 24px; line-height: 1;
  box-shadow: 0 6px 20px rgba(0,0,0,0.25); display: flex; align-items: center; justify-content: center;
  transition: transform .15s ease;
}
.launcher:hover { transform: scale(1.05); }

.panel {
  position: fixed; bottom: 88px; right: 20px; z-index: 2147483000;
  width: 380px; max-width: calc(100vw - 40px); height: 560px; max-height: calc(100vh - 120px);
  background: #fff; border-radius: 16px; box-shadow: 0 12px 40px rgba(0,0,0,0.22);
  display: flex; flex-direction: column; overflow: hidden;
}
.header {
  background: var(--accent); color: #fff; padding: 14px 16px; font-weight: 600; font-size: 15px;
  display: flex; align-items: center; justify-content: space-between;
}
.header .close { background: none; border: none; color: #fff; cursor: pointer; font-size: 20px; line-height: 1; }

.messages { flex: 1; overflow-y: auto; padding: 16px; background: #f7f7f8; }
.msg { margin-bottom: 12px; display: flex; }
.msg.user { justify-content: flex-end; }
.bubble {
  max-width: 80%; padding: 10px 13px; border-radius: 14px; font-size: 14px; line-height: 1.45; white-space: pre-wrap;
}
.msg.user .bubble { background: var(--accent); color: #fff; border-bottom-right-radius: 4px; }
.msg.bot .bubble { background: #fff; color: #1a1a1a; border: 1px solid #e6e6e6; border-bottom-left-radius: 4px; }

.typing .bubble { color: #888; }
.dot { display: inline-block; animation: blink 1.2s infinite; }
.dot:nth-child(2) { animation-delay: .2s; }
.dot:nth-child(3) { animation-delay: .4s; }
@keyframes blink { 0%,60%,100% { opacity: .2 } 30% { opacity: 1 } }

.composer { display: flex; padding: 10px; gap: 8px; border-top: 1px solid #ececec; background: #fff; }
.composer input {
  flex: 1; border: 1px solid #dcdcdc; border-radius: 20px; padding: 10px 14px; font-size: 14px; outline: none;
}
.composer input:focus { border-color: var(--accent); }
.composer button {
  border: none; background: var(--accent); color: #fff; border-radius: 20px; padding: 0 16px; cursor: pointer; font-size: 14px;
}
.composer button:disabled { opacity: .5; cursor: default; }
`;
