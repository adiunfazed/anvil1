package in.anvilapp.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AnvilWidgetPlugin.class);
        registerPlugin(AnvilUpdatePlugin.class);
        registerPlugin(AnvilAlarmPlugin.class);
        registerPlugin(AnvilStepsPlugin.class);
        registerPlugin(AnvilRunPlugin.class);
        registerPlugin(AnvilMediaPlugin.class);
        registerPlugin(AnvilVoicePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
