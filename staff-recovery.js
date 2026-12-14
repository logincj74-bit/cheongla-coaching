(() => {
  const get = id => document.getElementById(id);
  const requestForm = get('requestRecovery');
  const passwordForm = get('setRecoveryPassword');
  const status = get('recoveryStatus');
  const config = window.CHEONGLA_CONFIG;
  const fragment = new URLSearchParams(location.hash.slice(1));
  let token = fragment.get('type') === 'recovery' ? fragment.get('access_token') : null;

  if (location.hash || location.search) history.replaceState(null, '', location.pathname);

  function send(path, options = {}) {
    return fetch(config.supabaseUrl + path, {
      ...options,
      headers: {
        apikey: config.supabasePublishableKey,
        'Content-Type': 'application/json',
        ...(token ? {Authorization: 'Bearer ' + token} : {})
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    });
  }

  requestForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = requestForm.querySelector('button');
    const name = get('recoveryName').value.trim();
    const phone = get('recoveryPhone').value.replace(/[^0-9]/g, '');
    if (name.length < 2 || !/^01[016789][0-9]{7,8}$/.test(phone)) {
      status.textContent = '이름과 등록한 휴대전화번호를 확인해 주세요.';
      return;
    }
    button.disabled = true;
    status.textContent = '복구를 요청하고 있어요.';
    try {
      const response = await send('/functions/v1/cheongla-account-recovery', {
        method: 'POST',
        body: JSON.stringify({action: 'staff-email-recovery', name, phone})
      });
      if (!response.ok) throw new Error();
      requestForm.reset();
      status.textContent = '입력한 정보가 등록 내역과 일치하면 복구 메일이 도착합니다. 받은편지함과 스팸함을 확인해 주세요.';
    } catch {
      status.textContent = '복구를 요청하지 못했어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      button.disabled = false;
    }
  });

  passwordForm.addEventListener('submit', async event => {
    event.preventDefault();
    const password = get('newPassword').value;
    if (password.length < 8 || password !== get('confirmPassword').value) {
      status.textContent = '새 비밀번호를 8자 이상으로 두 번 동일하게 입력해 주세요.';
      return;
    }
    const button = passwordForm.querySelector('button');
    button.disabled = true;
    status.textContent = '새 비밀번호를 저장하고 있어요.';
    try {
      const response = await send('/auth/v1/user', {method: 'PUT', body: JSON.stringify({password})});
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        status.textContent = result.code === 'same_password'
          ? '기존 비밀번호와 다른 비밀번호를 입력해 주세요.'
          : result.code === 'weak_password'
            ? '더 길고 복잡한 비밀번호로 시도해 주세요.'
            : '비밀번호를 저장하지 못했어요. 링크가 만료됐다면 새 복구 메일을 요청해 주세요.';
        return;
      }
      await send('/auth/v1/logout?scope=global', {method: 'POST'}).catch(() => {});
      token = null;
      passwordForm.reset();
      passwordForm.hidden = true;
      status.textContent = '비밀번호를 변경했어요. 청라앱에서 새 비밀번호로 로그인하세요.';
    } catch {
      status.textContent = '연결을 확인한 뒤 다시 시도해 주세요.';
    } finally {
      button.disabled = false;
    }
  });

  if (token) {
    requestForm.hidden = true;
    status.textContent = '복구 링크를 확인하고 있어요.';
    send('/auth/v1/user')
      .then(async response => {
        if (!response.ok) throw new Error();
        const account = await response.json();
        if (!account.email || account.email.endsWith('.invalid')) throw new Error();
        get('recoveryHeading').textContent = '새 비밀번호 설정';
        get('recoveryIdentity').textContent = account.email;
        passwordForm.hidden = false;
        status.textContent = '';
      })
      .catch(() => {
        token = null;
        requestForm.hidden = false;
        status.textContent = '복구 링크를 확인하지 못했어요. 새 복구 메일을 요청해 주세요.';
      });
  } else if (fragment.has('error')) {
    status.textContent = '복구 링크가 만료됐거나 이미 사용됐어요. 새 복구 메일을 요청해 주세요.';
  }
})();
