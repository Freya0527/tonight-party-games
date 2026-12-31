<script>
import { resumeIfNeeded } from './core/socket.js'

export default {
  onLaunch() {
    resumeIfNeeded()
  },
  onShow() {
    // 从后台切回前台 / 手机锁屏解锁后，若连接已断就尝试恢复房间席位
    resumeIfNeeded()
  }
}
</script>

<style>
@import './styles/base.css';
</style>
