// Só mostra o perfil quando a sessão do servidor ainda é válida.
(() => {
    const scriptUrl = document.currentScript?.src || window.location.href;
    const siteRoot = new URL("../", scriptUrl);
    const areaUsuario = document.querySelector(".areaUsuario");
    const buscaCabecalho = document.querySelector(".barra-pesquisa #busca-cabecalho");

    if (buscaCabecalho) {
        buscaCabecalho.setAttribute("aria-label", "Buscar projetos sociais");
        buscaCabecalho.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" || !buscaCabecalho.value.trim()) return;

            const destino = new URL("Pages/projetos.html", siteRoot);
            destino.searchParams.set("busca", buscaCabecalho.value.trim());
            window.location.href = destino.href;
        });
    }

    if (!areaUsuario) return;

    async function carregarContaDaSessao() {
        try {
            const resposta = await fetch(new URL("api/auth/me", siteRoot), {
                credentials: "same-origin",
            });

            if (resposta.status === 401) {
                localStorage.removeItem("logado");
                localStorage.removeItem("nome");
                return;
            }
            if (!resposta.ok) return;

            const { user } = await resposta.json();
            if (!user || !["user", "ong"].includes(user.role)) return;

            localStorage.setItem("logado", user.role);
            localStorage.setItem("nome", user.name);

            const button = document.createElement("button");
            button.type = "button";
            button.className = user.role === "ong" ? "PerfilOng" : "PerfilUser";

            const icon = document.createElement("span");
            icon.className = "icone-perfil";
            icon.setAttribute("aria-hidden", "true");
            icon.textContent = "●";

            const label = document.createElement("span");
            label.textContent = "Meu perfil";
            button.append(icon, label);

            button.addEventListener("click", () => {
                const profilePage = user.role === "ong"
                    ? "Pages/PerfilOng.html"
                    : "Pages/PerfilUser.html";
                window.location.href = new URL(profilePage, siteRoot).href;
            });

            areaUsuario.replaceChildren(button);
        } catch {
            // Mantém os botões de visitante do HTML se a API estiver indisponível.
        }
    }

    carregarContaDaSessao();
})();
