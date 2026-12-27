import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { CameraPreset, LobbySceneController, ModelLoadStatus } from '../lobby/LobbyScene';
import { CharacterCustomization, CharacterDef, EmoteId, GraphicsTier } from '../../shared/types/lobby';

interface CharacterStage3DProps {
  character: CharacterDef;
  customization: CharacterCustomization;
  graphicsTier?: GraphicsTier;
  shadowsEnabled?: boolean;
  cameraPreset?: CameraPreset;
  zoom?: number;
  autoRotate?: boolean;
  emoteSignal?: { id: EmoteId; seq: number } | null;
  isAr?: boolean;
}

export function CharacterStage3D({
  character,
  customization,
  graphicsTier = 'medium',
  shadowsEnabled = true,
  cameraPreset = 'front',
  zoom = 1.05,
  autoRotate = false,
  emoteSignal,
  isAr = true,
}: CharacterStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<LobbySceneController | null>(null);
  const dragRef = useRef<{ id: number; lastX: number } | null>(null);
  const [status, setStatus] = useState<ModelLoadStatus>('loading');
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let ctrl: LobbySceneController | null = null;
    try {
      ctrl = new LobbySceneController(container, graphicsTier, (nextStatus) => {
        setStatus(nextStatus);
      });
      controllerRef.current = ctrl;
      ctrl.setAutoRotate(autoRotate);
      ctrl.setCameraPreset(cameraPreset);
      ctrl.setZoom(zoom);
      ctrl.setCustomizeOffset(false);
      void ctrl.setCharacter(character, customization);
    } catch {
      setContextLost(true);
      return;
    }

    const canvas = ctrl.getDomElement();
    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !controllerRef.current) return;
      controllerRef.current.updateSize(entry.contentRect.width, entry.contentRect.height);
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      ctrl?.dispose();
      controllerRef.current = null;
    };
    // Initialize stage once; prop updates synchronize via effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void controllerRef.current?.setCharacter(character, customization);
  }, [character, customization]);

  useEffect(() => {
    controllerRef.current?.setGraphicsTier(graphicsTier, shadowsEnabled);
  }, [graphicsTier, shadowsEnabled]);

  useEffect(() => {
    controllerRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    controllerRef.current?.setZoom(zoom);
  }, [zoom]);

  useEffect(() => {
    controllerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    if (emoteSignal?.id) {
      controllerRef.current?.playEmote(emoteSignal.id, false);
    }
  }, [emoteSignal]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = { id: e.pointerId, lastX: e.clientX };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || active.id !== e.pointerId) return;
    const dx = e.clientX - active.lastX;
    active.lastX = e.clientX;
    controllerRef.current?.addDragDelta(dx);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id === e.pointerId) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  return (
    <div
      className="relative w-full h-full select-none touch-none cursor-grab active:cursor-grabbing overflow-hidden"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div ref={mountRef} className="w-full h-full" />

      {!contextLost && status === 'loading' && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="rg-panel flex items-center gap-1.5 rounded-full px-2.5 py-1">
            <Loader2 className="w-3 h-3 text-[#fbbf24] animate-spin" />
            <span className="text-[9px] font-bold text-white whitespace-nowrap">
              {isAr ? 'جاري العرض...' : 'Loading...'}
            </span>
          </div>
        </div>
      )}

      {!contextLost && status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center p-2">
          <button
            type="button"
            onClick={() => void controllerRef.current?.setCharacter(character, customization, true)}
            className="rg-btn-gold inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-extrabold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{isAr ? 'إعادة التحميل' : 'Retry'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
