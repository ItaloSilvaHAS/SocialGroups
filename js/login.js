const formLogin = document.getElementById('formLogin');
const loginStatus = document.getElementById('loginStatus');
const loginButton = formLogin?.querySelector('[type="submit"]');

formLogin?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email').value.trim().toLowerCase();
    const senha = document.getElementById('password').value;
    loginStatus.hidden = true;
    loginStatus.textContent = '';
    loginButton.disabled = true;

    try {
        const resposta = await fetch('../api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ email, password: senha })
        });
        const resultado = await resposta.json();

        if (!resposta.ok) {
            loginStatus.textContent = `${resultado.error || 'Não foi possível entrar.'} Confira seus dados ou crie uma conta nesta instalação.`;
            loginStatus.hidden = false;
            return;
        }

        localStorage.setItem('logado', resultado.user.role);
        localStorage.setItem('nome', resultado.user.name);
        window.location.href = '../index.html';
    } catch {
        loginStatus.textContent = 'Não foi possível conectar ao servidor. Confira se ele está rodando e tente novamente.';
        loginStatus.hidden = false;
    } finally {
        loginButton.disabled = false;
    }
});