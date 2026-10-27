# TeyTey AutoReady 1.2.0

Extensão MV3 para Chrome que monitora lobbies da Gamers Club. O Auto Ready usa o seletor confirmado `button[data-test="btn:ready"]`. O Auto Join usa o botão real `button.EntryServerButton-sc-1ylcea4-4` e exige também o texto exato “Entrar no servidor”.

## Instalação

1. Extraia o ZIP para uma pasta permanente.
2. Abra `chrome://extensions` no Chrome e ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta que contém `manifest.json`.
4. Abra ou atualize uma aba da Gamers Club em um dos domínios configurados no `manifest.json`.
5. Abra o popup, clique em **Ativar** e ligue **Auto Ready** e/ou **Auto Join** conforme desejar.

A extensão inicia com os cliques automáticos pausados e as duas funções desmarcadas. A leitura passiva do status continua na aba ativa mesmo assim. As preferências, o ciclo atual e até 100 eventos ficam salvos em `chrome.storage.local` neste navegador. O popup pode ser fechado; o monitoramento continua na aba ativa da Gamers Club.

## Controles

- **Ativar** liga o monitoramento geral. Depois, escolha quais funções deseja usar.
- **Desativar** pausa o monitoramento e desmarca Auto Ready e Auto Join.
- Ligar Auto Ready ou Auto Join ativa também o monitoramento geral.
- Desligar a última função ativa pausa o monitoramento geral.

## O que a versão faz

- Observa mudanças dinâmicas do DOM com `MutationObserver` e uma verificação espaçada para navegação SPA.
- Acompanha as etapas de acesso ao site, lobby, partida, Ready, veto, anúncio e liberação da entrada.
- Usa um service worker para ativar a automação somente na aba selecionada; páginas da Gamers Club em segundo plano não recebem cliques.
- Reconhece lobby pelo caminho `/lobby` junto com elementos de jogadores, e reconhece `/match` como contexto de partida.
- Confirma somente `button[data-test="btn:ready"]`, se estiver visível e habilitado.
- Tenta entrar somente pelo botão identificado “Entrar no servidor”, se estiver visível e habilitado e Auto Join estiver ligado.
- Não repete Ready ou Join dentro do mesmo ciclo, mesmo depois de fechar o popup ou recarregar a página.
- Reconhece a interface de veto e um vídeo visível dentro de `/match`; nunca acelera nem oculta anúncios.
- Depois de enviar Auto Join, exibe `Já entrei na partida`. Só marca sucesso após essa confirmação manual, pois o navegador não comprova que o CS2 conectou ao servidor.
- Após o sucesso, mantém o ciclo bloqueado até `Finalizei a partida`. Esse botão registra o encerramento, preserva preferências e histórico e libera um novo ciclo.
- Desativar interrompe novas ações e preserva o ciclo em andamento.
- Limita a execução aos domínios Gamers Club listados no manifesto.

## Auto Join

O Auto Join aguarda o elemento `button.EntryServerButton-sc-1ylcea4-4` com o rótulo exato “Entrar no servidor”, além de verificar visibilidade e habilitação. Assim, a tentativa ocorre quando a própria página disponibiliza o botão após o fluxo normal, inclusive eventual anúncio. A extensão não bloqueia, pula nem acelera anúncios. Se a Gamers Club alterar a classe ou o texto, o seletor precisará ser atualizado.

Depois de enviar o clique, o popup pede confirmação em `Já entrei na partida`. O navegador pode exigir uma ação humana para abrir o jogo. O clique automático não garante que o aplicativo externo iniciou nem que conectou ao servidor.

## Atualização

Substitua os arquivos da pasta carregada pela nova versão e clique em **Atualizar** na página `chrome://extensions`. Se o Chrome não refletir as alterações, atualize também a aba da Gamers Club.

## Validação manual

Faça a validação primeiro em um ambiente de teste autorizado pela plataforma. Confirme estes casos:

1. Lobby aberto sem Ready: o estado deve permanecer aguardando.
2. Ready aparece dinamicamente, visível e habilitado: deve ocorrer um clique.
3. Ready está presente, mas desabilitado: nenhum clique deve ocorrer.
4. A confirmação foi enviada e o botão permanece na tela: não deve haver repetição.
5. A tela é renderizada novamente durante a mesma confirmação: não deve haver clique duplicado.
6. Ready desaparece e surge em uma nova partida: uma nova confirmação pode ser enviada.
7. Auto Ready é desligado durante a partida: confirmações seguintes devem parar.
8. Etapa de escolha/banimento de mapas: a extensão não deve alterar as escolhas.
9. Anúncio ainda está sendo exibido: a extensão não deve interferir nele.
10. Anúncio termina e o botão “Entrar no servidor” aparece habilitado: Auto Join deve enviar uma única tentativa.
11. A página navega ou re-renderiza sem recarga completa: o monitoramento deve continuar.
12. A Gamers Club solicita abrir CS2/Steam: confirme o comportamento do Chrome e use a ação manual se necessário.

## Testes automatizados

Com Node.js instalado, execute `node --test tests/*.test.js` na pasta da extensão. Os testes simulam estados do DOM e verificam o bloqueio em abas secundárias, detecção do lobby, Ready, veto, anúncio, Auto Join, bloqueio de cliques duplicados e ausência de sucesso falso após o clique. Eles não substituem validação na Gamers Club real.

Os seletores foram implementados com base nos trechos HTML fornecidos. O fluxo da plataforma ainda precisa ser validado em uma sessão real. Se os botões estiverem em iframe/Shadow DOM, o content script atual não os encontrará automaticamente.

## Privacidade e escopo

A extensão não faz chamadas de rede, não lê credenciais e não acessa cookies. Solicita `storage` para persistir preferências/ciclo e `activeTab` para identificar a aba selecionada quando o popup é aberto. O service worker compara IDs das abas para impedir ações em páginas da Gamers Club em segundo plano. Não aceita desafios, não escolhe mapas, não interage com anúncios e não controla o CS2.

Antes de usar automações em partidas reais, verifique as regras vigentes da Gamers Club e obtenha autorização da plataforma quando necessária.
