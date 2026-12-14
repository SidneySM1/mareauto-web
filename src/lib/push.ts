// Notificação no navegador (Web Push) — o lado do APP. O worker que RECEBE o push é
// `public/sw.js`; aqui mora quando pedir permissão, como inscrever o aparelho e o que dizer quando
// não dá.
//
// ── A REGRA QUE NÃO SE NEGOCIA ────────────────────────────────────────────────────────────────
// NUNCA chamar `Notification.requestPermission()` ao carregar a tela. O Chrome bloqueia pedido sem
// gesto do usuário, o Firefox bloqueia o site que pede de cara, e — o pior — a pessoa que recebe
// um diálogo que não pediu clica em "Bloquear" por reflexo. "Bloquear" é para SEMPRE: só se desfaz
// pelo cadeado da barra de endereço, que ninguém da oficina vai achar. Então o pedido sai de um
// toque explícito, e só depois de a tela explicar o que vai chegar.

/** Mesma string de `public/sw.js`. Se mudar lá, muda aqui. */
export const MENSAGEM_NAVEGAR = "mare-push-navegar";

/**
 * Em que pé está o push neste aparelho. É isto que o botão lê para saber o que mostrar.
 *
 * - `sem-suporte`      → o navegador não tem Push API (Safari antigo, navegador embutido de app).
 * - `precisa-instalar` → iOS/iPadOS: só funciona com o app na TELA INICIAL. Ver abaixo.
 * - `sem-servidor`     → a API não tem par VAPID configurado; nada a fazer pelo usuário.
 * - `bloqueado`        → a pessoa já negou. Não dá para pedir de novo por código.
 * - `desligado`        → dá para ligar: é o estado do botão "Ativar".
 * - `ligado`           → este aparelho está inscrito.
 */
export type EstadoDoPush = "sem-suporte" | "precisa-instalar" | "sem-servidor" | "bloqueado" | "desligado" | "ligado";

export interface AmbienteDoPush {
    /** `"serviceWorker" in navigator && "PushManager" in window && "Notification" in window` */
    temPush: boolean;
    /** `true` em iPhone/iPad (inclui o iPad que se declara "Macintosh" com toque). */
    ehApple: boolean;
    /** `true` quando o app está rodando instalado (`display-mode: standalone` ou `navigator.standalone`). */
    instalado: boolean;
    /** `Notification.permission` */
    permissao: NotificationPermission;
    /** A API devolveu chave pública VAPID. */
    servidorPronto: boolean;
    /** Já existe uma inscrição ativa neste navegador. */
    inscrito: boolean;
}

/**
 * Decide o estado a partir do ambiente. Função PURA e exportada porque o Vitest aqui roda em Node
 * SEM DOM: o botão em si não renderiza no teste, mas esta decisão — que é onde mora a regra — sim.
 *
 * A ORDEM importa, e é o ponto principal desta função:
 *
 * 1. **Sem suporte vem antes de tudo**: num navegador sem `PushManager`, nem `Notification.permission`
 *    existe, e ler isso derrubaria a tela.
 * 2. **`precisa-instalar` vem antes de `bloqueado` e de `desligado`**, e é a razão de esta função
 *    existir. O iOS 16.4+ tem Push API, mas SÓ com o app na tela inicial — no Safari em aba, o
 *    `requestPermission` resolve com `"denied"` sem mostrar diálogo nenhum. O sintoma é o pior
 *    possível: o botão não faz absolutamente nada. Então o iPhone fora do modo instalado recebe uma
 *    instrução ("Compartilhar → Adicionar à Tela de Início"), não um botão morto.
 * 3. **`sem-servidor` antes de `desligado`**: sem par VAPID na API, ativar daria erro no POST depois
 *    de a pessoa já ter concedido a permissão — concedida à toa.
 * 4. **`ligado` por último**, e depende de `permissao === "granted"`: a permissão revogada pelo
 *    cadeado do navegador deixa a inscrição velha no `PushManager`, e tratar isso como ligado faria
 *    a tela dizer que está tudo certo enquanto nada chega.
 */
export function estadoDoPush(a: AmbienteDoPush): EstadoDoPush {
    if (!a.temPush) return "sem-suporte";
    if (a.ehApple && !a.instalado) return "precisa-instalar";
    if (a.permissao === "denied") return "bloqueado";
    if (!a.servidorPronto) return "sem-servidor";
    if (a.permissao === "granted" && a.inscrito) return "ligado";
    return "desligado";
}

/** Lê o ambiente do navegador de verdade. Tudo com guarda: nada aqui pode derrubar a tela. */
export function lerAmbiente(extras: { servidorPronto: boolean; inscrito: boolean }): AmbienteDoPush {
    const temPush =
        typeof navigator !== "undefined" &&
        "serviceWorker" in navigator &&
        typeof window !== "undefined" &&
        "PushManager" in window &&
        "Notification" in window;

    return {
        temPush,
        ehApple: ehApple(),
        instalado: instalado(),
        permissao: temPush ? Notification.permission : "denied",
        servidorPronto: extras.servidorPronto,
        inscrito: extras.inscrito,
    };
}

/**
 * iPhone/iPad. O iPad com iPadOS 13+ se declara "Macintosh" no user agent — por isso a conferência
 * de toque, que é o que separa um iPad de um Mac de verdade.
 */
export function ehApple(): boolean {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua)) return true;
    return /Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document;
}

/** `true` quando o app está rodando instalado (a mesma regra de `pwa-install.tsx`). */
export function instalado(): boolean {
    if (typeof window === "undefined") return false;
    const comoApp = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
    const noIos = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    return comoApp || noIos;
}

/**
 * A chave pública VAPID chega em base64url e o `PushManager` exige `Uint8Array`. Pura, e testada:
 * um erro de padding aqui faz o `subscribe` falhar com "InvalidAccessError", que não diz nada sobre
 * a causa.
 */
export function chaveParaBytes(base64Url: string): Uint8Array<ArrayBuffer> {
    const base64 = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    const binario = atob(base64);
    // `new ArrayBuffer` explícito, e não `new Uint8Array(n)`: o tipo que o `PushManager` aceita em
    // `applicationServerKey` é `BufferSource` sobre `ArrayBuffer`, e o construtor curto é tipado
    // como `ArrayBufferLike` (que inclui `SharedArrayBuffer`) — o TypeScript recusa.
    const bytes = new Uint8Array(new ArrayBuffer(binario.length));
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return bytes;
}

/** O que o `pushApi.inscrever` precisa, extraído da inscrição do navegador. */
export interface DadosDaInscricao {
    endpoint: string;
    p256dh: string;
    auth: string;
}

/**
 * Extrai endpoint e chaves de uma `PushSubscription` do navegador. Pura (recebe o JSON), porque é
 * onde mora o caso chato: `toJSON().keys` pode vir sem as chaves em navegador antigo, e mandar isso
 * para a API viraria um 400 sem explicação.
 */
export function dadosDaInscricao(json: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }): DadosDaInscricao | null {
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!endpoint || !p256dh || !auth) return null;
    return { endpoint, p256dh, auth };
}

/** A inscrição atual deste navegador, se houver. Nunca lança. */
export async function inscricaoAtual(): Promise<PushSubscription | null> {
    try {
        if (!("serviceWorker" in navigator)) return null;
        const registro = await navigator.serviceWorker.getRegistration();
        if (!registro) return null;
        return await registro.pushManager.getSubscription();
    } catch {
        return null;
    }
}

/**
 * Pede a permissão e inscreve. CHAME SÓ DE DENTRO DE UM `onClick` — ver o bloco no topo do arquivo.
 * Devolve os dados para mandar à API, ou `null` quando a pessoa não autorizou.
 */
export async function pedirPermissaoEInscrever(chavePublica: string): Promise<DadosDaInscricao | null> {
    const permissao = await Notification.requestPermission();
    if (permissao !== "granted") return null;

    // `ready` e não `getRegistration`: o `subscribe` precisa de um worker ATIVO, e logo depois de um
    // deploy o registro existe mas ainda está instalando.
    const registro = await navigator.serviceWorker.ready;

    const existente = await registro.pushManager.getSubscription();
    // Já inscrito com OUTRA chave (o par VAPID do servidor mudou): o `subscribe` abaixo falharia com
    // "InvalidStateError" até alguém cancelar a antiga. Cancelar aqui é o que faz a troca de chave
    // não exigir que cada pessoa limpe os dados do navegador.
    if (existente && !mesmaChave(existente, chavePublica)) await existente.unsubscribe();

    const inscricao =
        (await registro.pushManager.getSubscription()) ??
        (await registro.pushManager.subscribe({
            // Sem isto o Chrome recusa a inscrição: ele exige a promessa de que todo push vai virar
            // um aviso visível, e é o que o `sw.js` faz (inclusive com carga ilegível).
            userVisibleOnly: true,
            applicationServerKey: chaveParaBytes(chavePublica),
        }));

    return dadosDaInscricao(inscricao.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } });
}

/** Cancela a inscrição neste navegador e devolve o endpoint que estava gravado (para avisar a API). */
export async function cancelarInscricao(): Promise<string | null> {
    const inscricao = await inscricaoAtual();
    if (!inscricao) return null;
    const endpoint = inscricao.endpoint;
    try {
        await inscricao.unsubscribe();
    } catch {
        // O navegador já pode ter descartado por conta própria; o que importa é a API esquecer.
    }
    return endpoint;
}

function mesmaChave(inscricao: PushSubscription, chavePublica: string): boolean {
    const atual = inscricao.options?.applicationServerKey;
    if (!atual) return false;
    const esperada = chaveParaBytes(chavePublica);
    const bytes = new Uint8Array(atual as ArrayBuffer);
    if (bytes.length !== esperada.length) return false;
    return bytes.every((b, i) => b === esperada[i]);
}
