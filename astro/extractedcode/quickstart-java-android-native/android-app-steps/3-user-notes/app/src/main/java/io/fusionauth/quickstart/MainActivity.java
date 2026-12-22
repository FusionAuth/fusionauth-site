package io.fusionauth.quickstart;

import android.content.Intent;
import android.os.Bundle;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;

import net.openid.appauth.AuthState;
import net.openid.appauth.AuthorizationException;
import net.openid.appauth.AuthorizationRequest;
import net.openid.appauth.AuthorizationResponse;
import net.openid.appauth.AuthorizationService;
import net.openid.appauth.ResponseTypeValues;

public class MainActivity extends AppCompatActivity {

    private AuthorizationService authService;

    private final ActivityResultLauncher<Intent> loginLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> {
                if (result.getData() == null) {
                    return;
                }
                AuthorizationResponse response = AuthorizationResponse.fromIntent(result.getData());
                AuthorizationException error = AuthorizationException.fromIntent(result.getData());
                if (response == null) {
                    return;
                }
                AuthState state = new AuthState(response, error);
                // Exchange the authorization code for tokens
                authService.performTokenRequest(response.createTokenExchangeRequest(), (tokens, tokenError) -> {
                    state.update(tokens, tokenError);
                    if (state.isAuthorized()) {
                        Auth.save(this, state);
                        showAccount();
                    }
                });
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Auth.load(this).isAuthorized()) {
            showAccount();
            return;
        }

        setContentView(R.layout.activity_main);
        authService = Auth.createService(this);

        findViewById(R.id.login_button).setOnClickListener(view -> startLogin());
    }

    private void startLogin() {
        AuthorizationRequest request = new AuthorizationRequest.Builder(
                Auth.CONFIG, Auth.CLIENT_ID, ResponseTypeValues.CODE, Auth.REDIRECT_URI)
                .setScope("openid email profile")
                .build();
        loginLauncher.launch(authService.getAuthorizationRequestIntent(request));
    }

    private void showAccount() {
        startActivity(new Intent(this, AccountActivity.class));
        finish();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (authService != null) {
            authService.dispose();
        }
    }
}
