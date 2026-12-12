// Catálogo estático da vitrine (mesmos produtos do HTML de index.html).
// Usado como fallback quando a API está fora do ar ou não configurada:
// a loja continua exibindo os produtos, mas SEM estoque inventado —
// nenhum item estático tem variações, então compra/checkout seguem
// bloqueados até a API responder com o estoque real.
window.MBV_STATIC_PRODUCTS = [
  {
    id: "pain",
    slug: "pain",
    nome: "Camiseta Pain",
    preco: 55,
    imagem: "imagens/camisa_pain.jpg",
    descricao: "Modelagem confortável com estampa exclusiva para looks urbanos.",
    categoria: { slug: "camisetas", nome: "Camiseta" },
    controlaTamanho: true
  },
  {
    id: "brooklyn",
    slug: "brooklyn",
    nome: "Camiseta do Brooklyn",
    preco: 65,
    imagem: "imagens/camisa_brooklyn.jpg",
    descricao: "Tecido premium, caimento moderno e estampa inspirada na cena de rua.",
    categoria: { slug: "camisetas", nome: "Camiseta" },
    controlaTamanho: true
  },
  {
    id: "galaxy",
    slug: "galaxy",
    nome: "Camiseta Galaxy",
    preco: 75,
    imagem: "imagens/camisa_desenho_coasta.jpg",
    descricao: "Estampa artística exclusiva com acabamento reforçado.",
    categoria: { slug: "camisetas", nome: "Camiseta" },
    controlaTamanho: true
  },
  {
    id: "anjelical",
    slug: "anjelical",
    nome: "Camiseta Anjelical",
    preco: 85,
    imagem: "imagens/camisa_anjo.jpg",
    descricao: "Peça limitada com detalhes bordados e acabamento premium.",
    categoria: { slug: "camisetas", nome: "Camiseta" },
    controlaTamanho: true
  },
  {
    id: "bone-street",
    slug: "bone-street",
    nome: "Boné Street",
    preco: 49,
    imagem: "imagens/bone_street.jpg",
    descricao: "Boné com aba curva e bordado exclusivo MBV.",
    categoria: { slug: "acessorios", nome: "Acessório" },
    controlaTamanho: false
  },
  {
    id: "bone-ossos",
    slug: "bone-ossos",
    nome: "Boné Ossos",
    preco: 49,
    imagem: "imagens/bone_bones.jpg",
    descricao: "Boné com aba curva e bordado exclusivo MBV.",
    categoria: { slug: "acessorios", nome: "Acessório" },
    controlaTamanho: false
  },
  {
    id: "jaqueta-nike",
    slug: "jaqueta-nike",
    nome: "Jaqueta Nike",
    preco: 199,
    imagem: "imagens/jaqueta_nike.jpg",
    descricao: "Jaqueta leve, resistente à água e com design urbano.",
    categoria: { slug: "jaquetas", nome: "Jaqueta" },
    controlaTamanho: true
  },
  {
    id: "zoro",
    slug: "zoro",
    nome: "Camiseta Zoro One Piece",
    preco: 59,
    imagem: "imagens/camisa_onepiace.jpg",
    descricao: "Camiseta confortável com estampa exclusiva de personagem.",
    categoria: { slug: "camisetas", nome: "Camiseta" },
    controlaTamanho: true
  }
];
