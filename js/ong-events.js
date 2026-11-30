(() => {
    const form = document.getElementById("eventEditor");
    const publications = document.getElementById("eventPublications");
    const status = document.getElementById("eventFormStatus");
    if (!form || !publications || !status) return;

    const fields = {
        id: document.getElementById("eventId"),
        title: document.getElementById("eventTitle"),
        description: document.getElementById("eventDescription"),
        start: document.getElementById("eventStart"),
        end: document.getElementById("eventEnd"),
        location: document.getElementById("eventLocation"),
        locationUrl: document.getElementById("eventLocationUrl"),
    };
    const saveButton = document.getElementById("eventSaveButton");
    const cancelButton = document.getElementById("eventCancelEdit");

    function setStatus(message, state = "") {
        status.textContent = message;
        if (state) status.dataset.state = state;
        else status.removeAttribute("data-state");
    }

    function displayDateTime(value) {
        if (!value) return "Horário não informado";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "Data inválida";
        return new Intl.DateTimeFormat("pt-BR", {
            dateStyle: "medium",
            timeStyle: "short",
        }).format(date);
    }

    function makeElement(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function renderPublications(items) {
        publications.replaceChildren();
        if (!items.length) {
            publications.append(makeElement("p", "event-publications-empty",
                "Você ainda não publicou eventos. Use o formulário para divulgar a primeira ação."));
            return;
        }

        for (const item of items) {
            const card = makeElement("article", "event-publication");
            const title = makeElement("h4", "event-publication__title", item.title);
            const details = makeElement("p", "event-publication__details",
                `${displayDateTime(item.start_at)} · ${item.location}`);
            const description = makeElement("p", "event-publication__description", item.description);
            const actions = makeElement("div", "event-publication__actions");

            const edit = makeElement("button", "event-publication__edit", "Editar");
            edit.type = "button";
            edit.addEventListener("click", () => beginEdit(item));

            const remove = makeElement("button", "event-publication__delete", "Excluir");
            remove.type = "button";
            remove.addEventListener("click", () => deletePublication(item));

            actions.append(edit, remove);
            card.append(title, details, description, actions);
            publications.append(card);
        }
    }

    async function loadPublications() {
        publications.setAttribute("aria-busy", "true");
        try {
            const response = await fetch("../api/profile/publications", {
                credentials: "same-origin",
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Não foi possível carregar seus eventos.");
            renderPublications(result.events || []);
        } catch (error) {
            publications.replaceChildren(makeElement(
                "p",
                "event-publications-empty event-publications-empty--error",
                error.message || "Não foi possível carregar seus eventos."
            ));
        } finally {
            publications.removeAttribute("aria-busy");
        }
    }

    function toLocalDateTime(value) {
        if (!value) return "";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "";
        date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
        return date.toISOString().slice(0, 16);
    }

    function beginEdit(item) {
        fields.id.value = item.id;
        fields.title.value = item.title || "";
        fields.description.value = item.description || "";
        fields.start.value = toLocalDateTime(item.start_at);
        fields.end.value = toLocalDateTime(item.end_at);
        fields.location.value = item.location || "";
        fields.locationUrl.value = item.location_url || "";
        saveButton.textContent = "Salvar alterações";
        cancelButton.hidden = false;
        setStatus("Editando este evento.");
        fields.title.focus();
        form.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function resetForm() {
        form.reset();
        fields.id.value = "";
        saveButton.textContent = "Publicar evento";
        cancelButton.hidden = true;
        setStatus("");
    }

    function serializeForm() {
        const startDate = new Date(fields.start.value);
        const endDate = fields.end.value ? new Date(fields.end.value) : null;
        if (Number.isNaN(startDate.getTime())) {
            throw new Error("Informe uma data e um horário de início válidos.");
        }
        if (endDate && (Number.isNaN(endDate.getTime()) || endDate <= startDate)) {
            throw new Error("O término precisa acontecer depois do início.");
        }

        return {
            title: fields.title.value.trim(),
            description: fields.description.value.trim(),
            start_at: startDate.toISOString(),
            end_at: endDate ? endDate.toISOString() : null,
            location: fields.location.value.trim(),
            location_url: fields.locationUrl.value.trim() || null,
        };
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        setStatus("");
        saveButton.disabled = true;

        try {
            const body = serializeForm();
            const editingId = fields.id.value;
            const response = await fetch(
                editingId ? `../api/events/${encodeURIComponent(editingId)}` : "../api/events",
                {
                    method: editingId ? "PATCH" : "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(body),
                }
            );
            const result = response.status === 204 ? {} : await response.json();
            if (!response.ok) throw new Error(result.error || "Não foi possível salvar o evento.");

            resetForm();
            setStatus(editingId ? "Evento atualizado." : "Evento publicado.", "success");
            await loadPublications();
        } catch (error) {
            setStatus(error.message || "Não foi possível salvar o evento.", "error");
        } finally {
            saveButton.disabled = false;
        }
    });

    cancelButton.addEventListener("click", resetForm);

    async function deletePublication(item) {
        if (!window.confirm(`Excluir o evento “${item.title}”?`)) return;
        setStatus("");

        try {
            const response = await fetch(`../api/events/${encodeURIComponent(item.id)}`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            const result = response.status === 204 ? {} : await response.json();
            if (!response.ok) throw new Error(result.error || "Não foi possível excluir o evento.");
            setStatus("Evento excluído.", "success");
            await loadPublications();
        } catch (error) {
            setStatus(error.message || "Não foi possível excluir o evento.", "error");
        }
    }

    loadPublications();
})();
