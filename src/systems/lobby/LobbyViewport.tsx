import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { CameraPreset, LobbySceneController, ModelLoadStatus } from './LobbyScene';
import { CharacterCustomization, CharacterDef, EmoteId, GraphicsTier, MapId } from '../../shared/types/lobby';

interface LobbyViewportProps {
  character: CharacterDef;
  customization: CharacterCustomization;
  selectedMapId?: MapId;
  graphicsTier: GraphicsTier;
  shadowsEnabled: boolean;
  autoRotate: boolean;
  cameraPreset: CameraPreset;
  zoom: number;
  customizeOffset?: boolean;
  paused?: boolean;
  resetSignal: number;
  emoteSignal?: { id: EmoteId; seq: number } | null;
  levelUpSignal?: number;
  loadingLabel: string;
  modelErrorTitle: string;
  retryLabel: string;
  fallbackTitle: string;
  fallbackDesc: string;
}

export function LobbyViewport({
  character,
  customization,
  selectedMapId,
  graphicsTier,
  shadowsEnabled,
  autoRotate,
  cameraPreset,
  zoom,
  customizeOffset = false,
  paused = false,
  resetSignal,
  emoteSignal,
  levelUpSignal = 0,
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
      if (selectedMapId) controller.setRoomBackdrop(selectedMapId);
      controller.setAutoRotate(autoRotate);
      controller.setCameraPreset(cameraPreset);
      controller.setZoom(zoom);
      controller.setCustomizeOffset(customizeOffset);
      controller.setPaused(paused);
    } catch {
      setContextLost(true);
      return;
    }

    const canvas = controller.getDomElement();
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => setContextLost(false);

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
    // Initialize renderer once; dynamic updates handled via dedicated effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void controllerRef.current?.setCharacter(character, customization);
  }, [character, customization]);

  useEffect(() => {
    controllerRef.current?.setRoomBackdrop(selectedMapId ?? null);
  }, [selectedMapId]);

  useEffect(() => {
    controllerRef.current?.setGraphicsTier(graphicsTier, shadowsEnabled);
  }, [graphicsTier, shadowsEnabled]);

  useEffect(() => {
    controllerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    controllerRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    controllerRef.current?.setZoom(zoom);
  }, [zoom]);

  useEffect(() => {
    controllerRef.current?.setCustomizeOffset(customizeOffset);
  }, [customizeOffset]);

  useEffect(() => {
    controllerRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    if (resetSignal > 0) controllerRef.current?.resetView();
  }, [resetSignal]);

  useEffect(() => {
    if (emoteSignal?.id) {
      controllerRef.current?.playEmote(emoteSignal.id, false);
    }
  }, [emoteSignal]);

  useEffect(() => {
    if (levelUpSignal > 0) {
      controllerRef.current?.triggerLevelUpFx();
    }
  }, [levelUpSignal]);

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
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 pointer-events-none z-20">
          <div className="rg-panel flex items-center gap-2 rounded-full px-3.5 py-1.5">
            <Loader2 className="w-3.5 h-3.5 text-[#d4af37] animate-spin" />
            <span className="text-[11px] font-bold text-white">{loadingLabel}</span>
          </div>
        </div>
      )}

      {!contextLost && loadStatus === 'error' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 p-2 pointer-events-auto z-20">
          <div className="rg-panel max-w-xs rounded-2xl px-4 py-3 text-center">
            <p className="text-xs font-bold text-[#f2cf66]">{modelErrorTitle}</p>
            {loadError && <p className="mt-1 text-[10px] text-[#d4d4d4] break-words">{loadError}</p>}
            <button
              type="button"
              onClick={() => void controllerRef.current?.setCharacter(character, customization, true)}
              className="rg-btn-gold mt-2 inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-extrabold cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              {retryLabel}
            </button>
          </div>
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center p-6 pointer-events-none bg-[#070916]">
          <div className="rg-panel max-w-sm rounded-2xl p-5 text-center">
            <p className="text-base font-bold text-[#d4af37]">{fallbackTitle}</p>
            <p className="mt-1.5 text-xs text-[#d4d4d4] leading-relaxed">{fallbackDesc}</p>
          </div>
        </div>
      )}
    </div>
  );
}
