let tipoContaAnterior;

function mostrarFormulario(tipo) {
    const formularios = {
        ong: document.getElementById("formOng"),
        usuario: document.getElementById("formUsuario"),
    };
    const formulario = formularios[tipo];
    if (!formulario) return;

    tipoContaAnterior = document.activeElement;
    document.querySelector(".selecao").hidden = true;
    document.getElementById("volte").hidden = true;
    formulario.classList.remove("oculto");
    formulario.querySelector(".voltar").focus();
}

function voltar() {
    document.getElementById("formOng").classList.add("oculto");
    document.getElementById("formUsuario").classList.add("oculto");
    document.querySelector(".selecao").hidden = false;
    document.getElementById("volte").hidden = false;
    tipoContaAnterior?.focus();
}


// O cadastro agora é validado e salvo pelo servidor no banco SQLite.
async function cadastrar(conta) {
    try {
        const resposta = await fetch('../api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(conta)
        });
        const resultado = await resposta.json();

        if (!resposta.ok) {
            alert(resultado.error || 'Não foi possível criar a conta.');
            return;
        }

        localStorage.setItem('logado', resultado.user.role);
        localStorage.setItem('nome', resultado.user.name);
        window.location.href = '../index.html';
    } catch {
        alert('Não foi possível conectar ao servidor. Tente novamente.');
    }
}

function cadastrarONG(event) {
    event.preventDefault();
    const nome  = document.getElementById('ongNome').value.trim();
    const cnpj  = document.getElementById('ongCnpj').value.trim();
    const email = document.getElementById('ongEmail').value.trim().toLowerCase();
    const senha = document.getElementById('ongSenha').value;

    if (!nome || !cnpj || !email || !senha) {
        alert('Preencha todos os campos');
        return;
    }
    cadastrar({ role: 'ong', name: nome, cnpj, email, password: senha });
}

function cadastrarUsuario(event) {
    event.preventDefault();
    const nome       = document.getElementById('userNome').value.trim();
    const nascimento = document.getElementById('userNascimento').value;
    const email      = document.getElementById('userEmail').value.trim().toLowerCase();
    const senha      = document.getElementById('userSenha').value;

    if (!nome || !email || !senha) {
        alert('Preencha nome, e-mail e senha');
        return;
    }
    cadastrar({ role: 'user', name: nome, birthDate: nascimento, email, password: senha });
}

document.getElementById('formCadastroOng')?.addEventListener('submit', cadastrarONG);
document.getElementById('formCadastroUsuario')?.addEventListener('submit', cadastrarUsuario);