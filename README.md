# Lunar

Editor de imagens em camadas que roda no navegador, publicado como Worker no Cloudflare. Para entrar é preciso fazer login. O administrador cria os usuários e cadastra as chaves da Claude e da OpenAI, que alimentam um assistente de edição dentro do editor.

## O que o editor faz

- **Camadas:** 16 modos de mesclagem, opacidade, máscaras, estilos (sombra, brilho externo e traçado), camadas de texto editáveis, arrastar para reordenar, mesclar e achatar.
- **Seleções:** retângulo, elipse, laço livre e poligonal, varinha mágica. Modos adicionar, subtrair e interseção. Suavizar, expandir, contrair e inverter. Pintura, filtros e ajustes respeitam bordas suaves.
- **Pintura:** pincel com dureza, fluxo, espaçamento e pressão de caneta. Também lápis, borracha, carimbo, subexposição e superexposição, degradê linear e radial, e balde de tinta com tolerância.
- **Formas e texto:** retângulo, retângulo arredondado, elipse, estrela e linha. Para texto: fonte, tamanho, negrito, itálico, alinhamento, entrelinha e espaçamento.
- **Transformar:** transformação livre (escala, rotação e espelhamento). Corte com proporções fixas. Tamanho da imagem, tamanho da tela com âncora, girar e espelhar.
- **Ajustes:** brilho e contraste, níveis, curvas, exposição, vibração, matiz e saturação (com colorir), equilíbrio de cores, preto e branco, sépia, inverter, posterizar e limiar.
- **Filtros:** desfoque gaussiano, máscara de nitidez, ruído, mosaico, relevo, detectar bordas e vinheta.
- **Interface:** tema escuro compacto (o claro fica em Exibir), abas de documentos, réguas e guias com encaixe, painéis em abas e painel Navegador.
- **Retoque:** dedo, desfocar e nitidez com pincel. Também há travar pixels transparentes, ativado com a tecla /.
- **Mais filtros:** desfoque de movimento, reduzir ruído (mediana), aberração cromática, renderizar nuvens e mapa de degradê.
- **Histórico:** até 40 passos, com painel para voltar a qualquer ponto. Há também histograma e conta-gotas com média.
- **Arquivos:** abre imagens, inclusive arrastando e colando. Salva o projeto em `.lunar`, mantendo camadas, máscaras e texto, e exporta PNG, JPEG ou WebP.
- **Assistente de IA:** Claude ou ChatGPT. A pergunta segue com uma cópia reduzida da imagem. Quando a IA sugere ajustes, um botão aplica tudo na camada ou numa camada nova, e Ctrl+Z desfaz.

## Movimento (vídeo e animação)

Use o botão **Imagem | Movimento** no topo para trocar de área, ou Alt+1 e Alt+2.

- **Composição:** tamanho, quadros por segundo, duração e cor de fundo.
- **Mídia:** importe fotos, vídeos e músicas. Também dá para arrastar arquivos para a área.
- **Linha do tempo:** arraste as barras para mover, puxe as pontas para cortar e divida no cursor. Também dá para duplicar, mudar a ordem, ocultar e silenciar.
- **Quadros-chave:** posição, escala, rotação, opacidade e desfoque, com interpolação linear, suave (F9) ou parada. J e K pulam entre quadros-chave.
- **Visor:** arraste para mover. Os cantos mudam a escala e, puxando por fora deles, a camada gira.
- **Animações prontas:** surgir, sumir, zoom lento, entrar pela esquerda e saltar.
- **Camadas de texto e sólido**, com modo de mesclagem por camada.
- **Exportar:** vídeo em MP4 ou WebM, com o som das camadas, gravado em tempo real. Também há exportação do quadro em PNG e projeto `.lunarmov`.

**Ligação com a aba Imagem:** *Enviar para Movimento* manda cada camada separada ou a imagem mesclada. Se você editar na aba Imagem e enviar de novo, as camadas já enviadas são atualizadas no lugar, sem perder as animações. No sentido contrário, *Quadro › Imagem* leva o quadro atual para a aba Imagem como nova camada.

Os atalhos seguem as convenções comuns dos editores de imagem. A lista completa está em **Editar › Atalhos de teclado**.

## Estrutura

```
worker/index.js      login, sessões, admin de usuários, chaves cifradas e proxy de IA
public/              editor (HTML, CSS e módulos JS, sem build)
public/js/core/      matemática de pixels e máscaras, testada em Node
migrations/          esquema do banco D1
tests/run.mjs        testes (npm test)
```

## Colocar no ar (Cloudflare)

O banco D1 `lunar` já foi criado e o esquema já está aplicado. O `wrangler.jsonc` aponta para ele.

1. No Cloudflare, abra **Workers & Pages › lunar › Settings › Variables and Secrets** e crie um secret chamado `LUNAR_SECRET` com um valor longo e aleatório. Guarde esse valor: ele é a chave de instalação e também cifra as chaves de API. Se for trocado, as chaves de IA precisam ser cadastradas de novo.
2. Faça um push para `main`, ou rode **Retry deployment** no painel, para o Worker publicar com o secret.
3. Abra `https://<seu-worker>/setup`, digite o valor do `LUNAR_SECRET` e crie o administrador. Essa página só funciona enquanto não existe nenhum usuário.
4. Em **/admin**, crie os usuários e cole as chaves da Anthropic e da OpenAI. O modelo de cada uma pode ser trocado no mesmo lugar.

## Segurança

- As senhas usam PBKDF2-SHA256 com 100 mil iterações e sal por usuário.
- As sessões ficam num cookie `HttpOnly`, `Secure` e `SameSite=Strict`. O banco guarda só o hash do token, e a sessão vale 7 dias.
- O login é bloqueado por 15 minutos depois de 10 tentativas erradas do mesmo IP.
- As chaves de API ficam cifradas com AES-GCM no D1 e nunca chegam ao navegador. Quem chama a Claude ou a OpenAI é o Worker.
- Todas as páginas e arquivos do editor exigem sessão válida. Só `/login` e `/setup` são públicos.

## Desenvolvimento local

```
npm install
echo 'LUNAR_SECRET="qualquer-coisa"' > .dev.vars
npx wrangler d1 migrations apply lunar --local
npm run dev        # http://localhost:8787
npm test
```
