(() => {
    const eventList = document.getElementById("eventList");
    const eventsStatus = document.getElementById("eventsStatus");
    if (!eventList || !eventsStatus) return;

    function makeElement(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function formatDateTime(value) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "Data a confirmar";
        return new Intl.DateTimeFormat("pt-BR", {
            dateStyle: "full",
            timeStyle: "short",
        }).format(date);
    }

    function participationAction(event, account) {
        if (!account) {
            const login = makeElement("a", "botao azul", "Entre para participar");
            login.href = "Login.html";
            return login;
        }

        if (account.role !== "user") {
            return makeElement("p", "event-participation-note",
                "A inscrição é exclusiva para contas de voluntário.");
        }

        const action = makeElement("button", "botao azul event-signup-button", "Quero participar");
        action.type = "button";
        action.addEventListener("click", async () => {
            action.disabled = true;
            action.textContent = "Enviando inscrição…";
            try {
                const response = await fetch(`../api/events/${encodeURIComponent(event.id)}/participate`, {
                    method: "POST",
                    credentials: "same-origin",
                });
                const result = response.status === 204 ? {} : await response.json();
                if (!response.ok) throw new Error(result.error || "Não foi possível concluir a inscrição.");
                action.textContent = "Inscrição enviada";
                action.classList.add("event-signup-button--complete");
            } catch (error) {
                action.disabled = false;
                action.textContent = "Quero participar";
                window.alert(error.message || "Não foi possível concluir a inscrição.");
            }
        });
        return action;
    }

    function renderEvents(items, account) {
        eventList.replaceChildren();
        if (!items.length) {
            eventsStatus.textContent = "Ainda não há eventos publicados. Volte em breve para conhecer novas ações.";
            eventsStatus.dataset.state = "empty";
            return;
        }

        eventsStatus.textContent = `${items.length} ${items.length === 1 ? "evento encontrado" : "eventos encontrados"}.`;
        eventsStatus.removeAttribute("data-state");

        for (const item of items) {
            const card = makeElement("article", "vaga event-card");
            const symbol = makeElement("span", "event-card-symbol", "Evento");
            symbol.setAttribute("aria-hidden", "true");

            const content = makeElement("div", "texto event-card-content");
            const title = makeElement("h2", "", item.title);
            const date = makeElement("p", "event-card-date", formatDateTime(item.start_at));
            const description = makeElement("p", "event-card-description", item.description);
            const organizer = makeElement("p", "event-card-organizer", `Organizado por ${item.ong_name}`);

            const location = item.location_url
                ? makeElement("a", "local event-card-location", item.location)
                : makeElement("span", "local event-card-location", item.location);
            if (item.location_url) {
                location.href = item.location_url;
                location.target = "_blank";
                location.rel = "noopener noreferrer";
                location.setAttribute("aria-label", `Ver local: ${item.location}`);
            }

            content.append(title, date, description, organizer, location);
            card.append(symbol, content, participationAction(item, account));
            eventList.append(card);
        }
    }

    async function loadEvents() {
        eventsStatus.textContent = "Carregando eventos…";
        try {
            const [eventsResponse, accountResponse] = await Promise.all([
                fetch("../api/events", { credentials: "same-origin" }),
                fetch("../api/auth/me", { credentials: "same-origin" }),
            ]);
            const eventsResult = await eventsResponse.json();
            if (!eventsResponse.ok) {
                throw new Error(eventsResult.error || "Não foi possível carregar os eventos.");
            }

            let account = null;
            if (accountResponse.ok) {
                const accountResult = await accountResponse.json();
                account = accountResult.user || null;
            }
            renderEvents(eventsResult.items || [], account);
        } catch (error) {
            eventList.replaceChildren();
            eventsStatus.textContent = error.message || "Não foi possível carregar os eventos.";
            eventsStatus.dataset.state = "error";
        }
    }

    loadEvents();
})();
