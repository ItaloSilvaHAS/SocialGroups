// Scripts compartilhados pelas páginas públicas do site.
const lista = document.querySelector(".lista");
if (lista) {
    lista.classList.add("animate__animated", "animate__fadeInDown");
}

function abrirPerfilOng() {
    window.location.href = new URL("Pages/PerfilOng.html", raizDoProjeto).href;
}

function abrirPerfilUser() {
    window.location.href = new URL("Pages/PerfilUser.html", raizDoProjeto).href;
}

const scriptDeNavegacao = document.currentScript;
const raizDoProjeto = new URL("../", scriptDeNavegacao?.src || window.location.href);

const areaUsuario = document.querySelector(".areaUsuario");
if (areaUsuario) {
    const tipoConta = localStorage.getItem("logado");
    if (tipoConta === "ong") {
        areaUsuario.innerHTML = '<button class="PerfilOng" type="button"><span class="icone-perfil" aria-hidden="true">●</span><span>Meu perfil</span></button>';
        areaUsuario.querySelector("button").addEventListener("click", abrirPerfilOng);
    } else if (tipoConta === "user") {
        areaUsuario.innerHTML = '<button class="PerfilUser" type="button"><span class="icone-perfil" aria-hidden="true">●</span><span>Meu perfil</span></button>';
        areaUsuario.querySelector("button").addEventListener("click", abrirPerfilUser);
    }
}

const menuBtn = document.getElementById("menuBtn");
const menuLista = document.getElementById("menuLista");
if (menuBtn && menuLista) {
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.addEventListener("click", () => {
        const aberto = menuLista.classList.toggle("ativo");
        menuBtn.setAttribute("aria-expanded", String(aberto));
    });
}

// A busca do cabeçalho leva à lista de projetos e organizações.
const buscaCabecalho = document.querySelector("nav .barra-pesquisa #pesquisa");
if (buscaCabecalho) {
    buscaCabecalho.setAttribute("aria-label", "Buscar projetos sociais");
    buscaCabecalho.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || !buscaCabecalho.value.trim()) return;
        const destino = new URL("../Pages/projetos.html", document.baseURI);
        destino.searchParams.set("busca", buscaCabecalho.value.trim());
        window.location.href = destino.href;
    });
}

function configurarCarrossel(ids, seletor, intervalo = true) {
    const radios = ids.map((id) => document.getElementById(id));
    if (radios.some((radio) => !radio)) return;

    let indiceAtual = Math.max(0, radios.findIndex((radio) => radio.checked));
    const mostrar = (indice) => {
        indiceAtual = (indice + radios.length) % radios.length;
        radios[indiceAtual].checked = true;
    };

    if (intervalo) {
        window.setInterval(() => mostrar(indiceAtual + 1), 15000);
    }

    const area = document.querySelector(seletor);
    if (area) {
        let inicioX = 0;
        area.addEventListener("touchstart", (event) => {
            inicioX = event.touches[0].clientX;
        }, { passive: true });
        area.addEventListener("touchend", (event) => {
            const distancia = event.changedTouches[0].clientX - inicioX;
            if (Math.abs(distancia) < 45) return;
            mostrar(indiceAtual + (distancia < 0 ? 1 : -1));
        }, { passive: true });
    }
}

configurarCarrossel(["radio1", "radio2", "radio3", "radio4"], ".conteudo .slider");
configurarCarrossel(["radio5", "radio6", "radio7", "radio8"], ".conteudo2 .slider");
