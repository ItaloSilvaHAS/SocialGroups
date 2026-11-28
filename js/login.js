document.getElementById('formLogin').addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email').value.trim().toLowerCase();
    const senha = document.getElementById('password').value;

    try {
        const resposta = await fetch('../api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ email, password: senha })
        });
        const resultado = await resposta.json();

        if (!resposta.ok) {
            alert(resultado.error || 'E-mail ou senha inválidos.');
            return;
        }

        localStorage.setItem('logado', resultado.user.role);
        localStorage.setItem('nome', resultado.user.name);
        window.location.href = '../index.html';
    } catch {
        alert('Não foi possível conectar ao servidor. Tente novamente.');
    }
});