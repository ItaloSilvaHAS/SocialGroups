function mostrarFormulario(tipo) {

    // Esconde os botões iniciais
    document.querySelector(".selecao").style.display = "none";

 // Esconde o botão voltar
    document.getElementById("volte").style.display = "none";

    // Mostra o formulário correto
    if (tipo === "ong") {
        document.getElementById("formOng").style.display = "block";
        
    }

    if (tipo === "usuario") {
        document.getElementById("formUsuario").style.display = "block";

    }
}


// Troca dos botões por Perfil !!

function voltar() {

    // Mostra os botões novamente
    document.querySelector(".selecao").style.display = "flex";

// Mostra o botão voltar novamente
    document.getElementById("volte").style.display = "block";

    // Esconde os formulários
    document.getElementById("formOng").style.display = "none";
    document.getElementById("formUsuario").style.display = "none";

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