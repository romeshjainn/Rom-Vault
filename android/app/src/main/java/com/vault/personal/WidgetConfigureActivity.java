package com.vault.personal;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.ListView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class WidgetConfigureActivity extends AppCompatActivity {

    private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);

        widgetId = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        setResult(RESULT_CANCELED, result());
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(this).getAppWidgetInfo(widgetId);
        if (info == null || !getPackageName().equals(info.provider.getPackageName())) {
            finish();
            return;
        }

        boolean card = CardWidget.class.getName().equals(info.provider.getClassName());
        String kind = card ? WidgetStore.CARDS : WidgetStore.ACCOUNTS;
        setTitle(card ? R.string.widget_pick_card : R.string.widget_pick_bank);
        setContentView(R.layout.widget_configure);

        WidgetStore store = new WidgetStore(this);
        JSONObject snapshot = store.read();
        JSONArray items = snapshot == null ? null : snapshot.optJSONArray(kind);
        List<String> ids = new ArrayList<>();
        List<String> rows = new ArrayList<>();
        for (int index = 0; items != null && index < items.length(); index++) {
            JSONObject item = items.optJSONObject(index);
            if (item == null) continue;
            String last4 = item.optString("last4");
            ids.add(item.optString("id"));
            rows.add(item.optString("label") + "\n" + item.optString("bank") + (last4.isEmpty() ? "" : " ·· " + last4));
        }

        ListView list = findViewById(R.id.widget_items);
        TextView message = findViewById(R.id.widget_message);
        Button open = findViewById(R.id.widget_open_vault);
        boolean empty = rows.isEmpty();
        list.setVisibility(empty ? View.GONE : View.VISIBLE);
        message.setVisibility(empty ? View.VISIBLE : View.GONE);
        open.setVisibility(empty ? View.VISIBLE : View.GONE);
        if (!store.isEnabled()) message.setText(R.string.widget_setup_off);
        else message.setText(snapshot == null ? R.string.widget_setup_open : R.string.widget_setup_empty);
        open.setOnClickListener((view) -> {
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
        });
        list.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, rows));
        list.setOnItemClickListener((parent, view, position, id) -> {
            store.choose(widgetId, ids.get(position));
            VaultWidget.draw(this, kind, new int[] { widgetId });
            if (store.showsAmounts()) Toast.makeText(this, R.string.widget_load_amount, Toast.LENGTH_LONG).show();
            setResult(RESULT_OK, result());
            finish();
        });
    }

    private Intent result() {
        return new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
    }
}
