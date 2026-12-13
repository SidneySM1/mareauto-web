// Prévia do modelo: a FOTO do carro que o dono pediu para aparecer no cadastro, nos cards e no Radar.
// Contrato PLANO §3.23: `{ brand, modelFamily, year, imageUrl?, size }`.
//
// A imagem vem da rota anônima do próprio backend (`/api/vehicles/preview/imagem?brand=&model=&year=`),
// que responde `204` quando não há foto. `<img>` com 204 dispara `onError`, e aí entra o fallback:
// silhueta por categoria + a bandeira da marca (TELAS §0). Nunca fica um retângulo vazio.
import { useEffect, useState } from "react";
import picapeSvg from "@/assets/veiculos/picape.svg";
import sedanSvg from "@/assets/veiculos/sedan.svg";
import suvSvg from "@/assets/veiculos/suv.svg";
import { BrandLogo } from "@/components/shared/brand-logo";
import type { VehicleCategory } from "@/lib/api/types";
import { previewImageUrl } from "@/lib/api/veiculos";
import { cx } from "@/utils/cx";

export interface VehiclePreviewProps {
    brand?: string | null;
    /** Nome CURTO do modelo ("Civic"); o nome FIPE completo não tem página na Wikipedia (RN-05). */
    modelFamily?: string | null;
    year?: number | null;
    /** URL pronta (`VeiculoResumo.imagemUrl` ou imagem própria do veículo). */
    imageUrl?: string | null;
    /** Silhueta usada no fallback. */
    category?: VehicleCategory | null;
    size?: "sm" | "md" | "lg" | "xl";
    /** Mostra a bandeira da marca sobre a imagem (padrão: sim). */
    showLogo?: boolean;
    logoUrl?: string | null;
    /** Legenda discreta embaixo (ex.: "Foto: Wikipedia"). */
    caption?: string | null;
    className?: string;
}

const ALTURAS = {
    sm: "h-16",
    md: "h-28",
    lg: "h-40",
    xl: "h-56",
} as const;

export function VehiclePreview({
    brand,
    modelFamily,
    year,
    imageUrl,
    category,
    size = "md",
    showLogo = true,
    logoUrl,
    caption,
    className,
}: VehiclePreviewProps) {
    const url = imageUrl ?? previewImageUrl(brand, modelFamily, year);
    const [estado, setEstado] = useState<"carregando" | "ok" | "falhou">(url ? "carregando" : "falhou");

    // Trocar de modelo no ComboBox troca a URL: volta para "carregando" para o fade-in acontecer de novo.
    useEffect(() => setEstado(url ? "carregando" : "falhou"), [url]);

    const descricao = [brand, modelFamily, year].filter(Boolean).join(" ");

    return (
        <figure className={cx("flex flex-col gap-1.5", className)}>
            <div className={cx("relative w-full overflow-hidden rounded-xl bg-secondary ring-1 ring-secondary ring-inset", ALTURAS[size])}>
                {url && estado !== "falhou" && (
                    <img
                        src={url}
                        alt={descricao ? `Foto de um ${descricao}` : "Foto do modelo"}
                        loading="lazy"
                        decoding="async"
                        onLoad={() => setEstado("ok")}
                        onError={() => setEstado("falhou")}
                        className={cx(
                            "size-full object-cover transition-opacity duration-300 motion-reduce:transition-none",
                            estado === "ok" ? "opacity-100" : "opacity-0",
                        )}
                    />
                )}

                {estado !== "ok" && (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <SilhuetaDoVeiculo category={category} className="h-1/2 w-full text-fg-quaternary" />
                    </div>
                )}

                {showLogo && (brand || logoUrl) && (
                    <div className="absolute bottom-2 left-2">
                        <BrandLogo brand={brand} src={logoUrl} size={size === "sm" ? "xs" : "sm"} onPhoto />
                    </div>
                )}
            </div>

            {caption && <figcaption className="text-xs text-quaternary">{caption}</figcaption>}
        </figure>
    );
}

/**
 * A arte por categoria. Van e utilitário leve dividem a do SUV — são as três altas, e numa silhueta
 * de 24 px a diferença entre elas não existe. Categoria nova sem arte cai no sedã: melhor um carro
 * genérico que um buraco na linha.
 */
const ARTE: Partial<Record<VehicleCategory, string>> = {
    Car: sedanSvg,
    Suv: suvSvg,
    Van: suvSvg,
    LightUtility: suvSvg,
    Pickup: picapeSvg,
};

/**
 * Silhueta por categoria.
 *
 * POR QUE MÁSCARA CSS E NÃO `<img>`: as artes são arquivos de uma cor só, servidos pelo Vite com
 * hash no nome (portanto guardados pelo navegador e pelo service worker). Um `<img>` as mostraria
 * com a cor que está DENTRO do arquivo — preto —, e isso é um carro preto num card escuro. Como
 * `mask-image` o arquivo entrega só a FORMA, e quem pinta é o CSS: `bg-current` faz a silhueta
 * seguir a cor do texto, e com ela o tema, exatamente como o desenho antigo fazia com `currentColor`.
 *
 * POR QUE NÃO FICARAM EMBUTIDAS, como a moto: são ilustrações traçadas, com 260 a 335 caminhos cada
 * (ver `scripts/silhuetas.mjs`). Embutidas seriam ~250 KB dentro do pacote de JavaScript, baixados e
 * analisados a cada carregamento. Como arquivo são 54 KB em gzip, pedidos uma vez e guardados.
 *
 * A MOTO CONTINUA SENDO DESENHO DE LINHA, porque não há arte traçada dela. É a única categoria em
 * outro estilo, e isto está anotado em vez de escondido: numa oficina de carros ela é rara, mas
 * quando aparecer vai destoar das vizinhas.
 */
export function SilhuetaDoVeiculo({ category, className }: { category?: VehicleCategory | null; className?: string }) {
    if (category !== "Motorcycle") {
        const arte = ARTE[category ?? "Car"] ?? sedanSvg;
        return (
            <span
                aria-hidden="true"
                // `bg-current` é a tinta, a máscara é o recorte. `contain` mantém a proporção dentro
                // da caixa que o chamador deu, então a mesma arte serve ao avatar de 24 px e à prévia
                // de 300 px sem arquivo separado.
                className={cx("block bg-current", className)}
                style={{
                    maskImage: `url(${arte})`,
                    WebkitMaskImage: `url(${arte})`,
                    maskSize: "contain",
                    WebkitMaskSize: "contain",
                    maskRepeat: "no-repeat",
                    WebkitMaskRepeat: "no-repeat",
                    maskPosition: "center",
                    WebkitMaskPosition: "center",
                }}
            />
        );
    }

    return (
        <svg viewBox="0 0 64 36" fill="none" aria-hidden="true" className={className}>
            <circle cx="13" cy="26" r="7.5" stroke="currentColor" strokeWidth="2.5" />
            <circle cx="51" cy="26" r="7.5" stroke="currentColor" strokeWidth="2.5" />
            <path d="M13 26l9-12h10l6 8h13M30 14l-4-6h8M43 22l5-9h6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}
