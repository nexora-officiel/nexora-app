import React, { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Sparkles,
  Type,
} from 'lucide-react';
import { PRESET_EDITABLE_SVGS } from '../data/initialFeed';
import { apiFetch, readJsonResponse } from '../utils/apiClient';

interface SvgLayerItem {
  index: number;
  id: string;
  visible: boolean;
  primaryColor: string;
}

interface SvgTextItem {
  index: number;
  text: string;
}

interface SvgLayerEditorProps {
  value: string;
  onChange: (nextSvg: string) => void;
}

function serializeSvgElement(svgEl: SVGSVGElement): string {
  const serializer = new XMLSerializer();
  return DOMPurify.sanitize(serializer.serializeToString(svgEl), {
    USE_PROFILES: { svg: true },
  });
}

function parseSvgDom(rawSvg: string): {
  sanitized: string;
  layers: SvgLayerItem[];
  texts: SvgTextItem[];
} {
  const sanitized = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitized, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) {
    return { sanitized, layers: [], texts: [] };
  }

  const groupNodes = Array.from(svgEl.children).filter(
    (el) => el.tagName.toLowerCase() === 'g'
  );

  const layers: SvgLayerItem[] = groupNodes.map((g, index) => {
    const id = g.getAttribute('id') || `Calque ${index + 1}`;
    const display = g.getAttribute('display');
    const shape = g.querySelector('rect, circle, path, polygon, text, line');
    const fillAttr =
      shape?.getAttribute('fill') && shape.getAttribute('fill') !== 'none'
        ? shape.getAttribute('fill')!
        : shape?.getAttribute('stroke') || '#FE2C55';
    const validHex = /^#[0-9A-Fa-f]{6}$/.test(fillAttr) ? fillAttr : '#FE2C55';

    return {
      index,
      id,
      visible: display !== 'none',
      primaryColor: validHex,
    };
  });

  const textNodes = Array.from(svgEl.querySelectorAll('text'));
  const texts: SvgTextItem[] = textNodes.map((t, index) => ({
    index,
    text: t.textContent ?? '',
  }));

  return { sanitized, layers, texts };
}

export function SvgLayerEditor({ value, onChange }: SvgLayerEditorProps) {
  const [aiPrompt, setAiPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentSvg = value || PRESET_EDITABLE_SVGS[0]?.svg || '';

  const handleInitBlankCanvas = () => {
    setErrorMsg(null);
    onChange(
      '<svg viewBox="0 0 360 480" xmlns="http://www.w3.org/2000/svg"><g id="Fond"><rect width="360" height="480" fill="#111116" /></g><g id="Texte"><text x="180" y="240" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="26" font-weight="bold">Mon texte</text></g></svg>'
    );
  };

  const parsed = useMemo(() => parseSvgDom(currentSvg), [currentSvg]);

  const mutateSvg = (mutator: (svgEl: SVGSVGElement) => void) => {
    if (!currentSvg) return;
    const clean = DOMPurify.sanitize(currentSvg, { USE_PROFILES: { svg: true } });
    const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    onChange(serializeSvgElement(svgEl));
  };

  const toggleLayerVisibility = (layerIdx: number) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g'
      );
      const target = groups[layerIdx];
      if (!target) return;
      if (target.getAttribute('display') === 'none') {
        target.removeAttribute('display');
      } else {
        target.setAttribute('display', 'none');
      }
    });
  };

  const moveLayer = (layerIdx: number, dir: -1 | 1) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g'
      );
      const nextIdx = layerIdx + dir;
      if (nextIdx < 0 || nextIdx >= groups.length) return;
      const current = groups[layerIdx];
      const sibling = groups[nextIdx];
      if (dir === -1) {
        svgEl.insertBefore(current, sibling);
      } else {
        svgEl.insertBefore(sibling, current);
      }
    });
  };

  const recolorLayer = (layerIdx: number, color: string) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g'
      );
      const target = groups[layerIdx];
      if (!target) return;
      const elements = target.querySelectorAll(
        'rect, circle, path, polygon, text, line'
      );
      elements.forEach((el) => {
        const currentFill = el.getAttribute('fill');
        const currentStroke = el.getAttribute('stroke');
        if (currentFill && currentFill !== 'none') {
          el.setAttribute('fill', color);
        } else if (currentStroke && currentStroke !== 'none') {
          el.setAttribute('stroke', color);
        }
      });
    });
  };

  const updateTextNode = (textIdx: number, nextText: string) => {
    mutateSvg((svgEl) => {
      const textNodes = Array.from(svgEl.querySelectorAll('text'));
      const node = textNodes[textIdx];
      if (node) {
        node.textContent = nextText;
      }
    });
  };

  const handleExportSvg = () => {
    if (!parsed.sanitized) return;
    const blob = new Blob([parsed.sanitized], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexora-calques.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateAiLayers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/layers/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt.trim() }),
      });
      const { data, isProxyRedirect } = await readJsonResponse<{
        svg?: string;
        error?: string;
      }>(res);
      if (isProxyRedirect) {
        setErrorMsg(
          'Requête bloquée par une redirection navigateur. Rechargez la page dans AI Studio ou déployez sur Render.'
        );
      } else if (!res.ok) {
        setErrorMsg(data?.error || 'Impossible de générer les calques IA.');
      } else if (data?.svg) {
        const cleanSvg = DOMPurify.sanitize(data.svg, {
          USE_PROFILES: { svg: true },
        });
        onChange(cleanSvg);
      } else {
        setErrorMsg('Réponse serveur invalide lors de la génération.');
      }
    } catch {
      setErrorMsg('Erreur réseau lors de la génération des calques.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Preset selector + New canvas + Export */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleInitBlankCanvas}
          className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs font-semibold text-white hover:border-[#25F4EE] cursor-pointer"
        >
          Nouveau canevas
        </button>

        {PRESET_EDITABLE_SVGS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              setErrorMsg(null);
              onChange(preset.svg);
            }}
            className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs font-semibold text-white hover:border-[#FE2C55] cursor-pointer"
          >
            {preset.label}
          </button>
        ))}

        {parsed.sanitized && (
          <button
            type="button"
            onClick={handleExportSvg}
            className="ml-auto px-3 py-1.5 rounded-lg bg-white text-black text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter .svg</span>
          </button>
        )}
      </div>

      {/* Server AI Layered SVG form */}
      <form onSubmit={handleGenerateAiLayers} className="flex gap-2">
        <input
          type="text"
          value={aiPrompt}
          onChange={(e) => setAiPrompt(e.target.value)}
          placeholder="Décrire un visuel à créer..."
          className="flex-1 h-10 px-3 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#FE2C55]"
        />
        <button
          type="submit"
          disabled={generating}
          className="h-10 px-3.5 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          {generating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>Créer</span>
        </button>
      </form>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Preview + Controls */}
      <div className="grid sm:grid-cols-2 gap-4 items-start">
        {parsed.sanitized ? (
          <div
            className="aspect-[3/4] w-full rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-center p-3 overflow-hidden"
            dangerouslySetInnerHTML={{ __html: parsed.sanitized }}
          />
        ) : (
          <div className="aspect-[3/4] w-full rounded-2xl bg-neutral-950 border border-dashed border-neutral-800 flex flex-col items-center justify-center p-6 text-center gap-3">
            <Layers className="w-8 h-8 text-neutral-600" />
            <p className="text-xs text-neutral-400">
              Aucun visuel pour le moment. Appuyez sur « Nouveau canevas » pour créer votre propre visuel.
            </p>
          </div>
        )}

        <div className="space-y-4">
          {/* <g> Layers Manager */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#25F4EE]" />
              <span>Calques (&lt;g&gt;)</span>
            </div>
            <div className="space-y-1.5">
              {parsed.layers.map((layer) => (
                <div
                  key={`${layer.id}-${layer.index}`}
                  className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-medium text-white truncate">
                    {layer.id}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="color"
                      aria-label={`Couleur ${layer.id}`}
                      value={layer.primaryColor}
                      onChange={(e) =>
                        recolorLayer(layer.index, e.target.value)
                      }
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => moveLayer(layer.index, -1)}
                      disabled={layer.index === 0}
                      aria-label="Monter le calque"
                      className="p-1 text-neutral-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(layer.index, 1)}
                      disabled={layer.index === parsed.layers.length - 1}
                      aria-label="Descendre le calque"
                      className="p-1 text-neutral-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLayerVisibility(layer.index)}
                      aria-label="Afficher ou masquer le calque"
                      className="p-1 text-neutral-300 hover:text-[#FE2C55] cursor-pointer"
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live <text> copy editing */}
          {parsed.texts.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-[#FE2C55]" />
                <span>Textes modifiables</span>
              </div>
              <div className="space-y-1.5">
                {parsed.texts.map((item) => (
                  <input
                    key={item.index}
                    type="text"
                    value={item.text}
                    onChange={(e) => updateTextNode(item.index, e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-none focus:border-[#25F4EE]"
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
