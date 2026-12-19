import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { LobbySceneController, ModelLoadStatus } from '../three/LobbyScene';
import { CharacterCustomization, CharacterDef, GraphicsTier } from '../types/lobby';

interface LobbyViewportProps {
  character: CharacterDef;
  customization: CharacterCustomization;
  graphicsTier: GraphicsTier;
  autoRotate: boolean;
  customizeFocus: boolean;
  resetSignal: number;
  loadingLabel: string;
  modelErrorTitle: string;
  retryLabel: string;
  fallbackTitle: string;
  fallbackDesc: string;
}

export function LobbyViewport({
  character,
  customization,
  graphicsTier,
  autoRotate,
  customizeFocus,
  resetSignal,
  loadingLabel,
  modelErrorTitle,
  retryLabel,
  fallbackTitle,
  fallbackDesc,
}: LobbyViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<LobbySceneController | null>(null);
  const dragPointerRef = useRef<{ id: number; lastX: number } | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [loadStatus, setLoadStatus] = useState<ModelLoadStatus>('loading');
  const [loadError, setLoadError] = useState<string>('');

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let controller: LobbySceneController | null = null;
    try {
      controller = new LobbySceneController(container, graphicsTier, (status, err) => {
        setLoadStatus(status);
        setLoadError(err ?? '');
      });
      controllerRef.current = controller;
      void controller.setCharacter(character, customization);
      controller.setAutoRotate(autoRotate);
      controller.setCustomizeFocus(customizeFocus);
    } catch {
      setContextLost(true);
      return;
    }

    const canvas = controller.getDomElement();
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !controllerRef.current) return;
      controllerRef.current.updateSize(entry.contentRect.width, entry.contentRect.height);
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controller?.dispose();
      controllerRef.current = null;
    };
    // Initialize renderer once; dynamic updates handled via dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void controllerRef.current?.setCharacter(character, customization);
  }, [character, customization]);

  useEffect(() => {
    controllerRef.current?.setGraphicsTier(graphicsTier);
  }, [graphicsTier]);

  useEffect(() => {
    controllerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    controllerRef.current?.setCustomizeFocus(customizeFocus);
  }, [customizeFocus]);

  useEffect(() => {
    if (resetSignal > 0) {
      controllerRef.current?.resetView();
    }
  }, [resetSignal]);

  const handleRetry = () => {
    void controllerRef.current?.setCharacter(character, customization, true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragPointerRef.current = { id: e.pointerId, lastX: e.clientX };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragPointerRef.current;
    if (!active || active.id !== e.pointerId) return;
    const dx = e.clientX - active.lastX;
    active.lastX = e.clientX;
    controllerRef.current?.addDragDelta(dx);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerRef.current?.id === e.pointerId) {
      dragPointerRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-0 select-none touch-none cursor-grab active:cursor-grabbing"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div ref={mountRef} className="w-full h-full" />

      {!contextLost && loadStatus === 'loading' && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="flex items-center gap-2.5 rounded-xl bg-[#110c2a]/85 border border-violet-400/35 px-4 py-2.5 backdrop-blur-md shadow-lg">
            <Loader2 className="w-4 h-4 text-amber-300 animate-spin" />
            <span className="text-xs font-semibold text-slate-100">{loadingLabel}</span>
          </div>
        </div>
      )}

      {!contextLost && loadStatus === 'error' && (
        <div className="fixed inset-0 flex items-center justify-center p-4 pointer-events-auto">
          <div className="max-w-xs rounded-2xl bg-[#120d2a]/92 border border-rose-400/40 p-4 text-center backdrop-blur-md shadow-xl">
            <p className="text-sm font-bold text-rose-200">{modelErrorTitle}</p>
            {loadError && <p className="mt-1 text-[11px] text-slate-300 break-words">{loadError}</p>}
            <button
              type="button"
              onClick={handleRetry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {retryLabel}
            </button>
          </div>
        </div>
      )}

      {contextLost && (
        <div
          className="absolute inset-0 flex items-center justify-center p-6 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 40%, rgba(109, 40, 217, 0.35), rgba(7, 5, 17, 0.96) 72%)',
          }}
        >
          <div className="max-w-sm rounded-xl bg-[#110c24]/95 border border-violet-400/30 p-5 text-center">
            <p className="text-base font-bold text-slate-100">{fallbackTitle}</p>
            <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">{fallbackDesc}</p>
          </div>
        </div>
      )}
    </div>
  );
}
